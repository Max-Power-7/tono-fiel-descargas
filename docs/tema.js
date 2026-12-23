/** Aplica el tema guardado antes de pintar la página, para que no parpadee. */
try {
    const guardado = localStorage.getItem("tonofiel:tema");
    if (/^\w{1,20}$/.test(guardado ?? "")) document.documentElement.dataset.tema = guardado;
} catch {
    // Sin almacenamiento (modo privado estricto) queda el tema principal.
}
