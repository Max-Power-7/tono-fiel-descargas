/**
 * Sonido de la página: notas y voces hechas por código, y el detector de tono del micrófono.
 *
 * El audio solo se crea dentro de un clic, un toque o una tecla (`despertar`): antes, los navegadores lo bloquean.
 */
const Sonido = (() => {
    const CLAVE = "tonofiel:sonido";
    let contexto = null;
    let salida = null;
    let activo = true;
    try {
        activo = localStorage.getItem(CLAVE) !== "no";
    } catch {
        // Sin almacenamiento, el sonido empieza activado en cada visita.
    }

    /** Frecuencia en Hz de una nota MIDI (69 = La4 = 440 Hz); admite decimales. */
    const hercios = (midi) => 440 * 2 ** ((midi - 69) / 12);

    /** Crea o reanuda el audio. Devuelve false si está silenciado o el navegador no lo permite. */
    function despertar() {
        if (!activo) return false;
        if (!contexto) {
            if (!window.AudioContext) return false;
            contexto = new AudioContext();
            salida = contexto.createDynamicsCompressor();
            const volumen = contexto.createGain();
            volumen.gain.value = 0.5;
            salida.connect(volumen).connect(contexto.destination);
        }
        if (contexto.state === "suspended") contexto.resume();
        return true;
    }

    /** Ganancia conectada a la salida, que empieza en silencio. */
    function canal() {
        const ganancia = contexto.createGain();
        ganancia.gain.value = 0;
        ganancia.connect(salida);
        return ganancia;
    }

    /**
     * Nota pulsada: seis armónicos; los agudos se apagan antes, como en una cuerda.
     * [brillo] sube los armónicos altos (cuerdas) o los baja (teclas).
     */
    function tocar(midi, { volumen = 0.35, dura = 2.2, brillo = 0.55 } = {}) {
        if (!contexto || !activo || contexto.state !== "running") return;
        const ahora = contexto.currentTime;
        const base = hercios(midi);
        for (let n = 1; n <= 6; n++) {
            const cuanto = dura / n ** 0.7;
            const oscilador = contexto.createOscillator();
            const ganancia = canal();
            // Las cuerdas reales tienen los armónicos un poco altos: ese detalle quita el sonido de alarma.
            oscilador.frequency.value = base * n * (1 + 0.0002 * n * n);
            ganancia.gain.setValueAtTime(0, ahora);
            ganancia.gain.linearRampToValueAtTime(volumen * brillo ** (n - 1), ahora + 0.006);
            ganancia.gain.exponentialRampToValueAtTime(0.0001, ahora + cuanto);
            oscilador.connect(ganancia);
            oscilador.start(ahora);
            oscilador.stop(ahora + cuanto);
        }
    }

    /**
     * Voz sostenida que se desliza entre notas: diente de sierra con dos formantes, parecido a una «a».
     * Devuelve `{ mover(midi), callar() }`, o null si no hay sonido.
     */
    function cantar(midi, volumen = 0.22) {
        if (!contexto || !activo) return null;
        const oscilador = contexto.createOscillator();
        const ganancia = canal();
        oscilador.type = "sawtooth";
        oscilador.frequency.value = hercios(midi);
        for (const [centro, q, nivel] of [
            [700, 5, 1],
            [1150, 7, 0.6],
        ]) {
            const filtro = contexto.createBiquadFilter();
            const parte = contexto.createGain();
            filtro.type = "bandpass";
            filtro.frequency.value = centro;
            filtro.Q.value = q;
            parte.gain.value = nivel;
            oscilador.connect(filtro).connect(parte).connect(ganancia);
        }
        ganancia.gain.setTargetAtTime(volumen, contexto.currentTime, 0.04);
        oscilador.start();
        return {
            mover: (nuevo) => oscilador.frequency.setTargetAtTime(hercios(nuevo), contexto.currentTime, 0.02),
            callar() {
                ganancia.gain.setTargetAtTime(0, contexto.currentTime, 0.05);
                oscilador.stop(contexto.currentTime + 0.4);
            },
        };
    }

    return {
        despertar,
        tocar,
        cantar,
        hercios,
        get activo() {
            return activo;
        },
        /** Activa o silencia todo, y lo recuerda para la próxima visita. */
        poner(valor) {
            activo = valor;
            if (contexto && !valor) contexto.suspend();
            if (valor) despertar();
            try {
                localStorage.setItem(CLAVE, valor ? "si" : "no");
            } catch {
                // Sin almacenamiento vale solo para esta visita.
            }
        },
    };
})();

/**
 * Micrófono: detecta la nota con el método de McLeod (MPM), el mismo que usa la app, en versión corta.
 * El sonido se analiza aquí mismo; no se graba ni se envía.
 */
const Oido = (() => {
    const VENTANA = 1024;
    let flujo = null;
    let contexto = null;
    let analizador = null;
    let reloj = 0;

    /**
     * Frecuencia de un tramo de audio, o null si es silencio, ruido o está fuera de 65 a 1100 Hz.
     *
     * 1. Descarta lo que suena muy bajo.
     * 2. Compara la onda consigo misma desplazada: vale 1 cuando el desplazamiento es un período exacto.
     * 3. Elige el primer máximo que llegue a 0,9 del mayor, para no caer una octava abajo, y lo afina
     *    con una parábola.
     */
    function frecuencia(onda, muestras) {
        let energia = 0;
        for (let i = 0; i < VENTANA; i++) energia += onda[i] * onda[i];
        if (Math.sqrt(energia / VENTANA) < 0.006) return null;

        const maximo = Math.min(Math.floor(muestras / 65), onda.length - VENTANA - 1);
        const parecido = new Float32Array(maximo + 1);
        for (let d = 0; d <= maximo; d++) {
            let producto = 0;
            let total = 0;
            for (let i = 0; i < VENTANA; i++) {
                const a = onda[i];
                const b = onda[i + d];
                producto += a * b;
                total += a * a + b * b;
            }
            parecido[d] = total ? (2 * producto) / total : 0;
        }

        const picos = [];
        let d = 1;
        while (d < maximo && parecido[d] > 0) d++;
        for (; d < maximo; d++) {
            if (parecido[d] > 0.5 && parecido[d] >= parecido[d - 1] && parecido[d] > parecido[d + 1]) picos.push(d);
        }
        const mayor = Math.max(0, ...picos.map((p) => parecido[p]));
        if (mayor < 0.82) return null;
        const elegido = picos.find((p) => parecido[p] >= mayor * 0.9);
        const [antes, justo, luego] = [parecido[elegido - 1], parecido[elegido], parecido[elegido + 1]];
        const curva = antes - 2 * justo + luego;
        const hz = muestras / (elegido + (curva ? (0.5 * (antes - luego)) / curva : 0));
        return hz <= 1100 ? hz : null;
    }

    /** Pide el micrófono y llama a [alOir] unas 30 veces por segundo con la nota MIDI (con decimales) o null. */
    async function abrir(alOir) {
        flujo = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        });
        contexto = new AudioContext();
        await contexto.resume();
        analizador = contexto.createAnalyser();
        analizador.fftSize = 2048;
        contexto.createMediaStreamSource(flujo).connect(analizador);
        const onda = new Float32Array(analizador.fftSize);
        reloj = setInterval(() => {
            analizador.getFloatTimeDomainData(onda);
            const hz = frecuencia(onda, contexto.sampleRate);
            alOir(hz && 69 + 12 * Math.log2(hz / 440));
        }, 33);
    }

    /** Suelta el micrófono: el navegador deja de mostrar que se está usando. */
    function cerrar() {
        clearInterval(reloj);
        flujo?.getTracks().forEach((pista) => pista.stop());
        contexto?.close();
        flujo = contexto = null;
    }

    return { abrir, cerrar, frecuencia };
})();
