/**
 * Movimiento de la página. Es adorno: sin este archivo, o con «reducir movimiento», todo se lee y funciona igual.
 *
 * La regla es una sola: la prisa desafina y la quietud afina. Los títulos llegan descuadrados y se asientan, el
 * logo se sacude al desplazar rápido y las cuerdas suenan al cruzarlas.
 */

/** Parte un texto en letras (`.letra`) sin cortar palabras; cada una lleva su desvío propio. */
function partirEnLetras(elemento) {
    let i = 0;
    const partir = (nodo) => {
        if (nodo.nodeType !== Node.TEXT_NODE) return [...nodo.childNodes].forEach(partir);
        const trozo = document.createDocumentFragment();
        for (const parte of nodo.textContent.replace(/\s+/g, " ").split(/( )/)) {
            if (parte === " " || !parte) {
                trozo.append(parte);
                continue;
            }
            const palabra = document.createElement("span");
            palabra.className = "palabra";
            for (const caracter of parte) {
                const letra = document.createElement("span");
                letra.className = "letra";
                letra.textContent = caracter;
                // Alterna arriba y abajo con distinta fuerza: al azar puro, a veces sale casi alineado.
                const signo = i % 2 ? 1 : -1;
                letra.style.setProperty("--n", (signo * (0.35 + Math.random() * 0.65)).toFixed(2));
                letra.style.setProperty("--m", (Math.random() * 2 - 1).toFixed(2));
                letra.style.setProperty("--k", Math.random().toFixed(2));
                letra.style.setProperty("--i", i++);
                palabra.append(letra);
            }
            trozo.append(palabra);
        }
        nodo.replaceWith(trozo);
    };
    if (!elemento.hasAttribute("aria-label")) elemento.setAttribute("aria-label", elemento.textContent.trim());
    partir(elemento);
    for (const hijo of elemento.children) hijo.setAttribute("aria-hidden", "true");
}

/* ───────── Entonación de la frase (también sin movimiento: es información) ───────── */

const Entonacion = (() => {
    const caja = buscar(".frase__letras");
    const texto = caja.textContent;
    const DESDE = texto.lastIndexOf(" ") + 1;
    let turno = 0;

    /** Altura de la voz en cada letra, en semitonos: ondula igual en las dos y cambia el final. */
    function semitonos(i, tono) {
        const cuerpo = 1.1 * Math.sin(i * 0.55) - i * 0.05;
        if (i < DESDE) return cuerpo;
        const avance = (i - DESDE + 1) / (texto.length - DESDE);
        const inicio = 1.1 * Math.sin(DESDE * 0.55) - DESDE * 0.05;
        return inicio + (tono === "cantadito" ? 3.1 * avance ** 1.4 : -2.4 * avance);
    }

    caja.textContent = "";
    const letras = [...texto].map((caracter, i) => {
        const letra = document.createElement("span");
        letra.className = i >= DESDE ? "letra letra--final" : "letra";
        letra.textContent = caracter;
        letra.style.setProperty("--i", i);
        letra.style.setProperty("--alto", (semitonos(i, "cantadito") * 0.24).toFixed(3));
        letra.style.setProperty("--bajo", (semitonos(i, "neutro") * 0.24).toFixed(3));
        caja.append(letra);
        return letra;
    });

    /** Coloca la franja roja detrás de la última palabra. */
    function medir() {
        const marco = frase.getBoundingClientRect();
        const [a, b] = [letras[DESDE].getBoundingClientRect(), letras.at(-1).getBoundingClientRect()];
        frase.style.setProperty("--final", `${a.left - marco.left - 8}px`);
        frase.style.setProperty("--final-ancho", `${b.right - a.left + 16}px`);
    }
    document.fonts.ready.then(medir);
    new ResizeObserver(medir).observe(frase);

    /** Tararea la frase y enciende cada letra a su tiempo. */
    frase.addEventListener("decir", () => {
        const mio = ++turno;
        const { tono } = frase.dataset;
        const voz = Sonido.cantar(52 + semitonos(0, tono), 0.26);
        const inicio = performance.now();
        const paso = (ahora) => {
            const i = Math.floor((ahora - inicio) / 78);
            const sigue = mio === turno && i < letras.length;
            letras.forEach((letra, n) => letra.classList.toggle("suena", sigue && n === i));
            if (!sigue) return voz?.callar();
            voz?.mover(52 + semitonos(i, tono));
            requestAnimationFrame(paso);
        };
        requestAnimationFrame(paso);
    });
})();

/* ───────── Cuerdas ───────── */

/** Una cuerda entre secciones: se pulsa con clic, al cruzarla con el puntero o sola cuando aparece. */
class Cuerda {
    constructor(boton) {
        this.boton = boton;
        this.midi = +boton.dataset.midi;
        this.fuerza = 0;
        this.punto = 0.5;
        this.inicio = 0;
        this.viva = false;
        if (!quieto.matches) this.dibujar();
        boton.addEventListener("click", (evento) => this.pulsar(evento.detail ? this.lugar(evento) : 0.3, 1, true));
    }

    /** Crea los trazos; las cuerdas graves llevan uno más para el entorchado. */
    dibujar() {
        const espacio = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(espacio, "svg");
        svg.setAttribute("aria-hidden", "true");
        const trazos = this.midi <= 50 ? 2 : 1;
        this.trazos = Array.from({ length: trazos }, () => svg.appendChild(document.createElementNS(espacio, "path")));
        this.boton.prepend(svg);
        this.trazar(0);
        new ResizeObserver(() => this.trazar(0)).observe(this.boton);

        // Cruzarla de arriba abajo (o al revés) con el ratón la hace sonar. En pantallas táctiles, con un toque.
        let lado = 0;
        this.boton.addEventListener("pointermove", (evento) => {
            const nuevo = Math.sign(evento.offsetY - this.boton.clientHeight / 2);
            if (lado && nuevo && nuevo !== lado) {
                this.pulsar(this.lugar(evento), limitar(Math.abs(evento.movementY) / 14, 0.35, 1), true);
            }
            if (nuevo) lado = nuevo;
        });
        this.boton.addEventListener("pointerleave", () => (lado = 0));
        new IntersectionObserver(
            ([entrada], vigia) => {
                if (!entrada.isIntersecting) return;
                vigia.disconnect();
                this.pulsar(0.25, 0.7, false);
            },
            { rootMargin: "0px 0px -25% 0px" }
        ).observe(this.boton);
    }

    /** Punto de la cuerda (0 a 1) bajo el puntero. */
    lugar(evento) {
        return limitar(evento.offsetX / this.boton.clientWidth, 0.05, 0.95);
    }

    /** Traza la cuerda en un instante: suma de armónicos con los nodos fijos en los extremos. */
    trazar(t) {
        const ancho = this.boton.clientWidth;
        const medio = this.boton.clientHeight / 2;
        let d = `M0 ${medio}`;
        if (this.fuerza) {
            for (let i = 1; i <= 72; i++) {
                const u = i / 72;
                let y = 0;
                for (let n = 1; n <= 5; n++) {
                    const peso = Math.sin(n * Math.PI * this.punto) / n ** 1.6;
                    y += peso * Math.sin(n * Math.PI * u) * Math.cos(n * t * 27) * Math.exp(-t * (1.5 + n * 0.7));
                }
                d += `L${(u * ancho).toFixed(1)} ${(medio + y * this.fuerza * medio * 0.8).toFixed(1)}`;
            }
        } else d += `H${ancho}`;
        for (const trazo of this.trazos) trazo.setAttribute("d", d);
    }

    pulsar(punto, fuerza, conSonido) {
        if (conSonido) Sonido.tocar(this.midi, { volumen: 0.45 * fuerza, dura: 3, brillo: 0.68 });
        if (quieto.matches) return;
        this.punto = punto;
        this.fuerza = fuerza;
        this.inicio = performance.now();
        this.boton.classList.add("suena");
        if (this.viva) return;
        this.viva = true;
        const paso = (ahora) => {
            const t = (ahora - this.inicio) / 1000;
            if (t > 0.35) this.boton.classList.remove("suena");
            if (t > 2.4) {
                this.fuerza = 0;
                this.viva = false;
            } else requestAnimationFrame(paso);
            this.trazar(Math.max(t, 0));
        };
        requestAnimationFrame(paso);
    }
}
buscarTodos(".cuerda").forEach((boton) => new Cuerda(boton));

/* ───────── Letras y prisa ───────── */

if (!quieto.matches) {
    const titulos = buscarTodos(".afinable");
    titulos.forEach(partirEnLetras);
    raiz.classList.add("viva");

    const vigia = new IntersectionObserver(
        (entradas) => {
            for (const { isIntersecting, target } of entradas) {
                if (!isIntersecting) continue;
                vigia.unobserve(target);
                target.classList.replace("espera", "llega");
                // Al terminar se quita la animación, que taparía el movimiento por prisa.
                setTimeout(() => target.classList.remove("llega"), 2200);
            }
        },
        { rootMargin: "0px 0px -15% 0px" }
    );
    for (const titulo of buscarTodos("h2.afinable")) {
        titulo.classList.add("espera");
        vigia.observe(titulo);
    }

    // Velocidad del desplazamiento, suavizada, de -1 a 1. El bucle se apaga solo cuando todo está quieto.
    let ultima = scrollY;
    let prisa = 0;
    let corriendo = false;
    const paso = () => {
        const medida = limitar((scrollY - ultima) / 90, -1, 1);
        ultima = scrollY;
        prisa += (medida - prisa) * 0.16;
        corriendo = Math.abs(prisa) > 0.004 || medida !== 0;
        if (!corriendo) prisa = 0;
        raiz.style.setProperty("--prisa", prisa.toFixed(3));
        raiz.style.setProperty("--prisa-abs", Math.abs(prisa).toFixed(3));
        if (corriendo) requestAnimationFrame(paso);
    };
    addEventListener(
        "scroll",
        () => {
            if (corriendo) return;
            corriendo = true;
            requestAnimationFrame(paso);
        },
        { passive: true }
    );
}
