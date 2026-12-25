/**
 * Lo que hace la página: afinar la portada, dibujar la voz, cambiar la frase, los diseños y los temas.
 * El movimiento de adorno está en vida.js; el sonido y el micrófono, en sonido.js.
 */
const raiz = document.documentElement;
const quieto = matchMedia("(prefers-reduced-motion: reduce)");
const buscar = (selector, dentro = document) => dentro.querySelector(selector);
const buscarTodos = (selector, dentro = document) => [...dentro.querySelectorAll(selector)];
const limitar = (n, min, max) => Math.max(min, Math.min(max, n));

const NOTAS = ["Do", "Do♯", "Re", "Re♯", "Mi", "Fa", "Fa♯", "Sol", "Sol♯", "La", "La♯", "Si"];
/** Nota MIDI más cercana y cuántos cents la separan. */
function leerNota(midi) {
    const cerca = Math.round(midi);
    return { nombre: NOTAS[((cerca % 12) + 12) % 12], octava: Math.floor(cerca / 12) - 1, cents: (midi - cerca) * 100 };
}
/** Cents con signo tipográfico: «+12 ¢», «−3 ¢». */
const textoCents = (c) => `${Math.round(c) === 0 ? "" : c > 0 ? "+" : "−"}${Math.abs(Math.round(c))} ¢`;

/* ───────── Sonido general ───────── */

const botonSonido = buscar("#sonido");
botonSonido.hidden = false;
const pintarSonido = () => botonSonido.setAttribute("aria-pressed", Sonido.activo);
pintarSonido();
botonSonido.addEventListener("click", () => {
    Sonido.poner(!Sonido.activo);
    pintarSonido();
});
for (const evento of ["pointerdown", "keydown"]) addEventListener(evento, () => Sonido.despertar(), { capture: true });

/* ───────── Portada: afinar la página ───────── */

const portada = buscar(".portada");
const medidor = buscar("#medidor");
const control = buscar("#afinacion");
const pista = buscar("#pista");
const nota = buscar("#nota");
const cents = buscar("#cents");
/** Cents con los que llega la página. */
const DESAFINADA = -38;
let desvio = 0;
let voces = [];
let festejo = 0;

/** Mueve la aguja y descuadra el título. [midi] cambia la nota mostrada (con el micrófono). */
function ponerDesvio(c, midi = 69) {
    desvio = limitar(c, -50, 50);
    const redondo = Math.round(desvio);
    portada.style.setProperty("--giro", `${desvio * 1.2}deg`);
    portada.style.setProperty("--desafine", Math.abs(redondo) <= 2 ? 0 : Math.abs(desvio) / 50);
    portada.classList.toggle("afinada", Math.abs(redondo) <= 5);
    control.value = redondo;
    const { nombre, octava } = leerNota(midi);
    nota.innerHTML = `${nombre}<sub>${octava}</sub>`;
    cents.textContent = textoCents(desvio);
}

/** Anima el desvío hasta un valor con un pequeño rebote; sin movimiento, salta directo. */
function llevarDesvio(meta, alLlegar) {
    if (quieto.matches) {
        ponerDesvio(meta);
        return alLlegar?.();
    }
    const desde = desvio;
    const inicio = performance.now();
    const turno = ++festejo;
    const paso = (ahora) => {
        if (turno !== festejo) return;
        const t = Math.min((ahora - inicio) / 1100, 1);
        ponerDesvio(meta + (desde - meta) * Math.exp(-6 * t) * Math.cos(9 * t) * (1 - t));
        if (t < 1) requestAnimationFrame(paso);
        else alLlegar?.();
    };
    requestAnimationFrame(paso);
}

/** La página quedó afinada: ondas, salto de letras y un La. */
function celebrar() {
    ponerDesvio(0);
    pista.textContent = "Afinada: La4, 440 Hz.";
    for (const midi of [57, 69, 76]) Sonido.tocar(midi, { volumen: 0.2, dura: 3 });
    portada.classList.remove("celebra");
    void portada.offsetWidth;
    portada.classList.add("celebra");
}

/** Al arrastrar suenan dos voces, el La exacto y el tuyo: el batido entre ambas se calma al acercarse. */
function sonarDesvio() {
    if (!voces.length) voces = [Sonido.cantar(69, 0.1), Sonido.cantar(69 + desvio / 100, 0.1)].filter(Boolean);
    voces[1]?.mover(69 + desvio / 100);
}

/** Termina el arrastre; si quedó a 6 cents o menos, encaja en la nota. */
function soltarDesvio() {
    voces.forEach((voz) => voz.callar());
    voces = [];
    if (Math.abs(desvio) <= 6) celebrar();
    else pista.textContent = `Le faltan ${Math.abs(Math.round(desvio))} cents. Lleva la aguja al centro.`;
}

const zona = buscar(".medidor__zona");
/** Cents que corresponden a la posición del puntero alrededor del centro del medidor. */
function centsDe(evento) {
    const caja = medidor.getBoundingClientRect();
    const escala = caja.width / 1200;
    const x = evento.clientX - caja.left - 600 * escala;
    const y = 620 * escala - (evento.clientY - caja.top);
    return (Math.atan2(x, y) * 180) / Math.PI / 1.2;
}
zona.addEventListener("pointerdown", (evento) => {
    if (Microfono.abierto) return;
    evento.preventDefault();
    zona.setPointerCapture(evento.pointerId);
    festejo++;
    portada.classList.add("arrastrando");
    portada.classList.remove("celebra");
    ponerDesvio(centsDe(evento));
    sonarDesvio();
});
zona.addEventListener("pointermove", (evento) => {
    if (!portada.classList.contains("arrastrando")) return;
    ponerDesvio(centsDe(evento));
    sonarDesvio();
});
for (const evento of ["pointerup", "pointercancel"]) {
    zona.addEventListener(evento, () => {
        if (!portada.classList.contains("arrastrando")) return;
        portada.classList.remove("arrastrando");
        soltarDesvio();
    });
}
let pausaControl = 0;
control.addEventListener("input", () => {
    festejo++;
    ponerDesvio(+control.value);
    Sonido.tocar(69 + desvio / 100, { volumen: 0.2, dura: 0.6 });
    clearTimeout(pausaControl);
    pausaControl = setTimeout(soltarDesvio, 700);
});

if (quieto.matches) {
    pista.textContent = "Mueve la aguja para desafinar la página.";
} else {
    // La página se deja ver afinada un momento y después se le va el tono: así se entiende el juego.
    pista.textContent = "Esta página está desafinada. Lleva la aguja al centro.";
    document.fonts.ready.then(() => setTimeout(() => desvio === 0 && !festejo && llevarDesvio(DESAFINADA), 900));
}

/* ───────── Micrófono ───────── */

const botonesMicro = buscarTodos("[data-microfono]");
const Microfono = {
    abierto: false,
    /** Última nota oída (MIDI con decimales) o null en silencio. */
    midi: null,

    async alternar() {
        if (this.abierto) return this.cerrar();
        try {
            festejo++;
            clearTimeout(pausaControl);
            await Oido.abrir((midi) => this.oir(midi));
            this.abierto = true;
            this.avisar("Te escucho: canta o toca una nota. El sonido se analiza aquí y no se envía.");
        } catch (error) {
            const negado = error.name === "NotAllowedError";
            this.avisar(
                negado
                    ? "El navegador no tiene permiso para usar el micrófono. Actívalo en el candado de la dirección."
                    : "No se encontró un micrófono que se pueda usar."
            );
        }
        this.pintar();
    },

    cerrar() {
        Oido.cerrar();
        this.abierto = false;
        this.midi = null;
        this.avisar("Micrófono apagado.");
        this.pintar();
        llevarDesvio(0);
    },

    /** Lleva lo que se oye a la portada; el historial lee `midi` por su cuenta. */
    oir(midi) {
        this.midi = midi;
        if (midi === null) return;
        const nuevo = leerNota(midi).cents;
        // Un filtro corto quita el temblor de la aguja, salvo al cambiar de nota.
        ponerDesvio(Math.abs(nuevo - desvio) > 40 ? nuevo : desvio + (nuevo - desvio) * 0.35, midi);
    },

    avisar(texto) {
        pista.textContent = texto;
        buscar("#reto-estado").textContent = texto;
    },

    pintar() {
        for (const boton of botonesMicro) {
            boton.setAttribute("aria-pressed", this.abierto);
            boton.textContent = this.abierto ? "Dejar de escuchar" : "Probar con mi voz";
        }
    },
};
for (const boton of botonesMicro) {
    boton.hidden = !navigator.mediaDevices?.getUserMedia;
    boton.addEventListener("click", () => Microfono.alternar());
}
document.addEventListener("visibilitychange", () => document.hidden && Microfono.abierto && Microfono.cerrar());

/* ───────── Historial ───────── */

const Historial = (() => {
    const lienzo = buscar("#rollo");
    const pincel = lienzo.getContext("2d");
    const teclas = buscarTodos(".rollo__teclas button");
    const estado = buscar("#reto-estado");
    const verNota = buscar("#rollo-nota");
    const verCents = buscar("#rollo-cents");
    const [GRAVE, FILAS, SEGUNDOS] = [60, 13, 7];
    /** Melodía de muestra: nota y segundos. null es un respiro. */
    const MELODIA = [
        [64, 0.9],
        [67, 0.7],
        [69, 1.5],
        [67, 0.5],
        [64, 1.1],
        [null, 0.5],
        [62, 0.6],
        [64, 0.6],
        [65, 0.8],
        [64, 0.5],
        [60, 1.6],
        [null, 0.8],
    ];
    const DURA = MELODIA.reduce((suma, [, d]) => suma + d, 0);
    let ancho = 0;
    let alto = 0;
    let puntos = [];
    let tinta = {};
    let dedo = null;
    let voz = null;
    let objetivo = null;
    let sostenido = 0;
    let anterior = 0;
    let visible = false;

    /** Vuelve a leer los colores del tema. */
    function leerTinta() {
        const estilo = getComputedStyle(raiz);
        for (const c of ["panel", "franja", "linea", "texto", "tenue", "acento", "cerca", "lejos"]) {
            tinta[c] = estilo.getPropertyValue(`--${c}`).trim();
        }
    }

    /** Altura en el lienzo de una nota: cada fila es un semitono y su centro es la nota exacta. */
    const altura = (midi) => ((GRAVE + FILAS - 0.5 - midi) / FILAS) * alto;
    /** Nota que corresponde a una altura. */
    const notaEn = (y) => limitar(GRAVE + FILAS - 0.5 - (y / alto) * FILAS, GRAVE - 0.4, GRAVE + 12.4);
    /** Lleva a la octava que se ve las notas que quedan fuera del gráfico (con el micrófono). */
    function plegar(midi) {
        if (midi === null || (midi >= GRAVE - 0.5 && midi <= GRAVE + 12.5)) return midi;
        return GRAVE + ((((midi - GRAVE + 0.5) % 12) + 12) % 12) - 0.5;
    }

    /** Voz de muestra: llega a cada nota desde abajo, tiene vibrato y se cae un poco al final. */
    function fantasma(segundo) {
        let t = segundo % DURA;
        for (const [midi, dura] of MELODIA) {
            if (t < dura) {
                if (midi === null) return null;
                const ataque = -1.1 * Math.exp(-t * 13);
                const vibrato = Math.min(t, 0.6) * 0.42 * Math.sin(t * 35);
                const caida = -0.5 * Math.max(0, t - dura + 0.22);
                return midi + ataque + vibrato + caida * 3;
            }
            t -= dura;
        }
        return null;
    }

    /** Rellena los últimos segundos con la voz de muestra: el gráfico nunca aparece vacío ni con un hueco. */
    function sembrar() {
        anterior = performance.now() / 1000;
        puntos = [];
        for (let t = SEGUNDOS; t > 0; t -= 1 / 60) puntos.push({ t: anterior - t, midi: fantasma(anterior - t) });
    }

    /** Color según cuánto se aleja del semitono más cercano. */
    function color(midi) {
        const c = Math.abs(midi - Math.round(midi)) * 100;
        return c <= 15 ? tinta.acento : c <= 32 ? tinta.cerca : tinta.lejos;
    }

    /** Dibuja filas, objetivo, línea y punto actual. */
    function dibujar(ahora) {
        pincel.fillStyle = tinta.panel;
        pincel.fillRect(0, 0, ancho, alto);
        for (let i = 0; i < FILAS; i++) {
            const y = (i / FILAS) * alto;
            if (NOTAS[(12 - i) % 12].includes("♯")) {
                pincel.fillStyle = tinta.franja;
                pincel.fillRect(0, y, ancho, alto / FILAS);
            }
            pincel.fillStyle = tinta.linea;
            pincel.fillRect(0, y, ancho, 1);
        }

        const cabeza = ancho * 0.82;
        const x = (t) => cabeza - ((ahora - t) / SEGUNDOS) * cabeza;
        if (objetivo !== null) {
            pincel.strokeStyle = tinta.texto;
            pincel.lineWidth = 2;
            pincel.setLineDash([10, 9]);
            pincel.beginPath();
            pincel.moveTo(0, altura(objetivo));
            pincel.lineTo(ancho, altura(objetivo));
            pincel.stroke();
            pincel.setLineDash([]);
        }

        pincel.lineWidth = Math.max(4, alto / 95);
        pincel.lineCap = pincel.lineJoin = "round";
        for (let i = 1; i < puntos.length; i++) {
            const [a, b] = [puntos[i - 1], puntos[i]];
            // Ni un corte de tiempo ni un salto de octava plegada son parte de la línea.
            if (a.midi === null || b.midi === null || b.t - a.t > 0.2 || Math.abs(a.midi - b.midi) > 6) continue;
            pincel.strokeStyle = color(b.midi);
            pincel.beginPath();
            pincel.moveTo(x(a.t), altura(a.midi));
            pincel.lineTo(x(b.t), altura(b.midi));
            pincel.stroke();
        }

        const ultimo = puntos.at(-1);
        if (ultimo && ultimo.midi !== null) {
            pincel.fillStyle = color(ultimo.midi);
            pincel.globalAlpha = 0.25;
            pincel.beginPath();
            pincel.arc(x(ultimo.t), altura(ultimo.midi), alto / 26, 0, 7);
            pincel.fill();
            pincel.globalAlpha = 1;
            pincel.beginPath();
            pincel.arc(x(ultimo.t), altura(ultimo.midi), alto / 60, 0, 7);
            pincel.fill();
        }
    }

    /** Escribe la nota actual y enciende su tecla. */
    function anunciar(midi, real) {
        const actual = midi === null ? null : Math.round(midi);
        for (const tecla of teclas) tecla.classList.toggle("toca", +tecla.dataset.midi === actual);
        if (midi === null) return;
        const { nombre, octava, cents: desviada } = leerNota(real);
        verNota.textContent = `${nombre}${octava}`;
        verCents.textContent = textoCents(desviada);
        verNota.parentElement.style.color = color(midi);
    }

    /** Suma el tiempo que la voz se mantiene en la nota pedida; con un segundo, está lograda. */
    function juzgar(midi, delta) {
        if (objetivo === null || (dedo === null && !Microfono.abierto)) return;
        const distancia = midi === null ? null : (midi - objetivo) * 100;
        if (distancia !== null && Math.abs(distancia) <= 22) {
            sostenido += delta;
            if (sostenido < 1) return void (estado.textContent = "Ahí está. Mantenla…");
            estado.textContent = `Lo lograste: ${leerNota(objetivo).nombre} sostenido un segundo.`;
            for (const paso of [0, 4, 7]) Sonido.tocar(objetivo + 12 + paso, { volumen: 0.14, dura: 1.4 });
            objetivo = null;
            return;
        }
        sostenido = 0;
        if (distancia !== null)
            estado.textContent = distancia > 0 ? "Estás más arriba: baja." : "Estás más abajo: sube.";
    }

    /** Un cuadro: elige quién canta (micrófono, puntero o la muestra), guarda el punto y dibuja. */
    function paso(marca) {
        if (!visible) return;
        requestAnimationFrame(paso);
        const ahora = marca / 1000;
        const delta = Math.min(ahora - anterior, 0.1);
        anterior = ahora;
        const real = Microfono.abierto ? Microfono.midi : (dedo ?? (quieto.matches ? null : fantasma(ahora)));
        const midi = plegar(real);
        puntos.push({ t: ahora, midi });
        while (puntos.length && ahora - puntos[0].t > SEGUNDOS) puntos.shift();
        anunciar(midi, real);
        juzgar(midi, delta);
        dibujar(ahora);
    }

    /** Empieza o termina de cantar con el puntero. */
    function cantar(y) {
        dedo = notaEn(y);
        voz ??= Sonido.cantar(dedo);
        voz?.mover(dedo);
    }
    function callar() {
        dedo = null;
        voz?.callar();
        voz = null;
    }

    // 1. En el lienzo se canta con el botón del ratón apretado o con el dedo quieto; las teclas sirven de riel
    //    para deslizar el dedo sin mover la página.
    for (const zonaCanto of [lienzo, buscar(".rollo__teclas")]) {
        const desde = (evento) => evento.clientY - lienzo.getBoundingClientRect().top;
        zonaCanto.addEventListener("pointerdown", (evento) => {
            if (Microfono.abierto) return;
            zonaCanto.setPointerCapture(evento.pointerId);
            cantar(desde(evento));
        });
        zonaCanto.addEventListener("pointermove", (evento) => dedo !== null && cantar(desde(evento)));
        for (const fin of ["pointerup", "pointercancel"]) zonaCanto.addEventListener(fin, callar);
    }
    // 2. Con el teclado, Enter o espacio sobre una tecla la hace sonar.
    for (const tecla of teclas) {
        tecla.addEventListener("click", (evento) => evento.detail === 0 && Sonido.tocar(+tecla.dataset.midi));
    }

    const boton = buscar("#reto");
    boton.hidden = false;
    boton.addEventListener("click", () => {
        const previo = objetivo;
        do objetivo = GRAVE + 1 + Math.floor(Math.random() * 11);
        while (objetivo === previo);
        sostenido = 0;
        // El gráfico pudo quedar fuera de la pantalla: sin verlo no hay a qué apuntar.
        lienzo.scrollIntoView({ block: "nearest" });
        Sonido.tocar(objetivo, { dura: 2.6 });
        estado.textContent = Microfono.abierto
            ? `Canta un ${leerNota(objetivo).nombre}: es la línea punteada, en la octava que te quede cómoda.`
            : `Es un ${leerNota(objetivo).nombre}: mantén pulsado el gráfico sobre la línea punteada, o usa tu voz.`;
    });

    new ResizeObserver(() => {
        const densidad = Math.min(devicePixelRatio || 1, 2);
        ancho = lienzo.clientWidth;
        alto = lienzo.clientHeight;
        lienzo.width = ancho * densidad;
        lienzo.height = alto * densidad;
        pincel.setTransform(densidad, 0, 0, densidad, 0, 0);
        dibujar(anterior);
    }).observe(lienzo);
    new IntersectionObserver(([entrada]) => {
        if (visible === entrada.isIntersecting) return;
        visible = entrada.isIntersecting;
        if (!visible) return callar();
        sembrar();
        requestAnimationFrame(paso);
    }).observe(lienzo);

    leerTinta();
    sembrar();
    return { leerTinta, repintar: () => dibujar(anterior) };
})();

/* ───────── Ejercicios ───────── */

/**
 * La escalera: un patrón que sube de a medio tono hasta el tope de la voz elegida y vuelve, como en la app.
 * Los tonos son los mismos que calcularía el programa sin margen de comodidad.
 */
(() => {
    const TIEMPO = 230;
    const escalera = buscar("#escalera");
    const caja = buscar(".escalera__notas");
    const [alto, bajo] = buscarTodos(".escalera__limite", escalera);
    const boton = buscar("#vocalizar");
    const voz = buscar("#voz");
    const estado = buscar("#vocalizar-estado");
    const botones = buscarTodos("[data-patron]");
    let patron = [];
    let [min, max] = [45, 69];
    let reloj = 0;

    const nombre = (midi) => `${leerNota(midi).nombre}${leerNota(midi).octava}`;

    /** Lleva las notas a la altura de una tónica; el movimiento lo hace el CSS. */
    function subirA(tonica) {
        escalera.style.setProperty("--tono", (tonica - min) / (max - min));
    }

    /** Arma las barras del patrón y los límites de la voz. */
    function armar() {
        patron = botones
            .find((b) => b.getAttribute("aria-pressed") === "true")
            .dataset.patron.split(" ")
            .map(Number);
        [min, max] = voz.value.split(" ").map(Number);
        alto.textContent = nombre(max);
        bajo.textContent = nombre(min);
        caja.replaceChildren(
            ...patron.map((semitonos, i) => {
                const barra = document.createElement("i");
                barra.style.setProperty("--x", i / patron.length);
                barra.style.setProperty("--ancho", 1 / patron.length);
                barra.style.setProperty("--y", semitonos / (max - min));
                return barra;
            })
        );
        subirA(min);
    }

    function parar(texto) {
        clearTimeout(reloj);
        reloj = 0;
        boton.textContent = "Escuchar";
        for (const barra of caja.children) barra.classList.remove("suena");
        if (texto) estado.textContent = texto;
    }

    /** Recorre los tonos: sube, y baja sin repetir el más agudo. */
    function empezar() {
        const suben = [];
        for (let t = min; t + Math.max(...patron) <= max; t++) suben.push(t);
        const tonos = [...suben, ...suben.slice(0, -1).reverse()];
        let tono = 0;
        let paso = 0;
        boton.textContent = "Parar";
        estado.textContent = `De ${nombre(min)} a ${nombre(max)}, ida y vuelta: ${tonos.length} tonos.`;
        const seguir = () => {
            // 1. Terminado un patrón, se respira y se cambia de tono.
            if (paso === patron.length) {
                caja.lastElementChild.classList.remove("suena");
                paso = 0;
                tono++;
                if (tono === tonos.length) return parar("Listo. En la app, ahora verías qué notas acertaste.");
                subirA(tonos[tono]);
                reloj = setTimeout(seguir, TIEMPO * 2);
                return;
            }
            // 2. Suena la nota y se enciende su barra.
            [...caja.children].forEach((barra, i) => barra.classList.toggle("suena", i === paso));
            Sonido.tocar(tonos[tono] + patron[paso], { volumen: 0.3, dura: 1.1 });
            paso++;
            reloj = setTimeout(seguir, paso === patron.length ? TIEMPO * 2 : TIEMPO);
        };
        subirA(tonos[0]);
        seguir();
    }

    boton.hidden = false;
    boton.addEventListener("click", () => (reloj ? parar() : empezar()));
    /** Cambiar algo mientras suena empieza de nuevo con lo elegido. */
    const cambiar = () => {
        const sonaba = reloj !== 0;
        parar();
        armar();
        if (sonaba) empezar();
    };
    for (const elegido of botones) {
        elegido.addEventListener("click", () => {
            for (const otro of botones) otro.setAttribute("aria-pressed", otro === elegido);
            cambiar();
        });
    }
    voz.addEventListener("change", cambiar);
    // Fuera de la pantalla no debe seguir sonando.
    new IntersectionObserver(([entrada]) => !entrada.isIntersecting && reloj && parar()).observe(escalera);
    document.addEventListener("visibilitychange", () => document.hidden && reloj && parar());
    armar();
})();

/* ───────── Frase del locutor ───────── */

const frase = buscar("#frase");
const botonesTono = buscarTodos("button[data-tono]");
for (const boton of botonesTono) {
    boton.addEventListener("click", () => {
        const { tono } = boton.dataset;
        frase.dataset.tono = tono;
        for (const otro of botonesTono) otro.setAttribute("aria-pressed", otro === boton);
        buscar("#frase-estado").textContent =
            tono === "cantadito" ? "El final sube 3,1 semitonos." : "El final baja 2,4 semitonos.";
        // vida.js la escucha para tararear la frase letra por letra.
        frase.dispatchEvent(new CustomEvent("decir"));
    });
}

/* ───────── Diseños ───────── */

const cartas = buscarTodos(".carta");
const botonesDiseno = buscarTodos("[data-diseno]");
/** Pasa una carta al frente y ordena las demás detrás. */
function ponerDiseno(elegido) {
    cartas.forEach((carta, i) => (carta.dataset.puesto = (i - elegido + cartas.length) % cartas.length));
    for (const boton of botonesDiseno) boton.setAttribute("aria-pressed", +boton.dataset.diseno === elegido);
}
for (const boton of botonesDiseno) {
    boton.addEventListener("click", () => {
        ponerDiseno(+boton.dataset.diseno);
        Sonido.tocar(55 + [0, 4, 7, 12][+boton.dataset.diseno], { volumen: 0.18, dura: 1 });
    });
}
cartas.forEach((carta, i) => carta.addEventListener("click", () => ponerDiseno(i)));
ponerDiseno(0);

/* ───────── Temas ───────── */

const teclasTema = buscarTodos("[data-poner]");
/** Marca la tecla del tema activo. */
function marcarTema() {
    for (const tecla of teclasTema) tecla.setAttribute("aria-pressed", tecla.dataset.poner === raiz.dataset.tema);
    buscar('meta[name="theme-color"]').content = getComputedStyle(raiz).getPropertyValue("--fondo").trim();
}
/** Cambia los colores de toda la página y lo recuerda. */
function ponerTema(id) {
    raiz.dataset.tema = id;
    Historial.leerTinta();
    Historial.repintar();
    marcarTema();
    try {
        localStorage.setItem("tonofiel:tema", id);
    } catch {
        // Sin almacenamiento vale solo para esta visita.
    }
}
for (const tecla of teclasTema) {
    tecla.addEventListener("click", () => {
        Sonido.tocar(+tecla.dataset.midi);
        let id = tecla.dataset.poner;
        if (id === "azar") {
            const otros = teclasTema.map((t) => t.dataset.poner).filter((t) => t !== "azar" && t !== raiz.dataset.tema);
            id = otros[Math.floor(Math.random() * otros.length)];
        }
        const caja = tecla.getBoundingClientRect();
        raiz.style.setProperty("--desde-x", `${caja.left + caja.width / 2}px`);
        raiz.style.setProperty("--desde-y", `${caja.bottom - 30}px`);
        if (document.startViewTransition && !quieto.matches) document.startViewTransition(() => ponerTema(id));
        else ponerTema(id);
    });
}
if (!teclasTema.some((t) => t.dataset.poner === raiz.dataset.tema)) raiz.dataset.tema = "nocheCeleste";
marcarTema();
Historial.leerTinta();
