const URL_DATOS = "/api/ventas";

let datosVentas = [];
let graficoGoogle = null;

const colores = {
    "Smartphone A": "#2563eb",
    "Smartphone B": "#10b981",
    "Tablet X": "#f59e0b"
};

google.charts.load("current", { packages: ["corechart"] });
google.charts.setOnLoadCallback(iniciarDashboard);

async function cargarDatos() {
    const respuesta = await fetch(`${URL_DATOS}?t=${Date.now()}`, {
        headers: { Accept: "application/json" },
        cache: "no-store"
    });

    if (!respuesta.ok) {
        throw new Error(`Error HTTP ${respuesta.status} al cargar ${URL_DATOS}.`);
    }

    const datos = await respuesta.json();
    if (!Array.isArray(datos)) {
        throw new Error("La respuesta del servidor no contiene una lista de datos.");
    }

    return datos.filter(d => d && typeof d === "object").map(d => ({
        ...d,
        producto: String(d.producto ?? "Sin producto"),
        mes: String(d.mes ?? "Sin mes"),
        ventas: numero(d.ventas),
        ingresos: numero(d.ingresos),
        precio: numero(d.precio)
    }));
}

function numero(valor) {
    const n = Number(valor);
    return Number.isFinite(n) ? n : 0;
}

async function iniciarDashboard() {
    try {
        datosVentas = await cargarDatos();
        const elementoGoogle = document.getElementById("graficoGoogle");
        if (elementoGoogle) {
            graficoGoogle = new google.visualization.ColumnChart(elementoGoogle);
        }
        dibujarGoogle();
        dibujarD3();
        actualizarResumen();
        mostrarError("");
    } catch (error) {
        console.error("Error al iniciar el dashboard:", error);
        mostrarError("No se pudo cargar el dashboard. Comprueba el servidor y la ruta /api/ventas.");
    }
}

function mostrarError(mensaje) {
    const destino = document.getElementById("mensajeError");
    if (!destino) return;
    destino.textContent = mensaje;
    destino.hidden = !mensaje;
}

function dibujarGoogle() {
    if (!graficoGoogle) return;

    if (datosVentas.length === 0) {
        graficoGoogle.clearChart();
        return;
    }

    const productos = [...new Set(datosVentas.map(d => d.producto))];
    const meses = [...new Set(datosVentas.map(d => d.mes))];
    const tabla = new google.visualization.DataTable();
    tabla.addColumn("string", "Mes");
    productos.forEach(producto => tabla.addColumn("number", producto));

    meses.forEach(mes => {
        const fila = [mes];
        productos.forEach(producto => {
            const total = datosVentas
                .filter(d => d.mes === mes && d.producto === producto)
                .reduce((suma, d) => suma + d.ventas, 0);
            fila.push(total);
        });
        tabla.addRow(fila);
    });

    graficoGoogle.draw(tabla, {
        title: "Ventas mensuales por producto",
        colors: productos.map(p => colores[p] || "#64748b"),
        legend: { position: "bottom" },
        hAxis: { title: "Mes" },
        vAxis: { title: "Número de ventas", minValue: 0 },
        chartArea: { left: 75, top: 55, width: "80%", height: "65%" },
        animation: { startup: true, duration: 700, easing: "out" },
        height: 350
    });
}

function dibujarD3() {
    const contenedor = document.getElementById("graficoD3");
    if (!contenedor || typeof d3 === "undefined") return;

    d3.select(contenedor).selectAll("svg").remove();
    if (datosVentas.length === 0) return;

    const ancho = Math.max(320, contenedor.clientWidth || 700);
    const alto = 390;
    const margen = { top: 25, right: 30, bottom: 70, left: 85 };
    const anchoInterior = ancho - margen.left - margen.right;
    const altoInterior = alto - margen.top - margen.bottom;
    const svg = d3.select(contenedor).append("svg")
        .attr("width", "100%")
        .attr("height", alto)
        .attr("viewBox", `0 0 ${ancho} ${alto}`)
        .attr("preserveAspectRatio", "xMidYMid meet");
    const grafico = svg.append("g")
        .attr("transform", `translate(${margen.left},${margen.top})`);

    const maxVentas = d3.max(datosVentas, d => d.ventas) || 1;
    const maxIngresos = d3.max(datosVentas, d => d.ingresos) || 1;
    const escalaX = d3.scaleLinear().domain([0, maxVentas * 1.2]).range([0, anchoInterior]);
    const escalaY = d3.scaleLinear().domain([0, maxIngresos * 1.2]).range([altoInterior, 0]);
    const escalaRadio = d3.scaleSqrt().domain([0, maxIngresos || 1]).range([7, 32]);

    grafico.append("g").attr("transform", `translate(0,${altoInterior})`)
        .call(d3.axisBottom(escalaX).ticks(6));
    grafico.append("text").attr("x", anchoInterior / 2).attr("y", altoInterior + 45)
        .attr("text-anchor", "middle").attr("fill", "#334155").text("Ventas");
    grafico.append("g").call(d3.axisLeft(escalaY).ticks(5)
        .tickFormat(valor => "$" + d3.format(",")(valor)));
    grafico.append("text").attr("transform", "rotate(-90)")
        .attr("x", -altoInterior / 2).attr("y", -62)
        .attr("text-anchor", "middle").attr("fill", "#334155").text("Ingresos");

    const tooltip = d3.select("#tooltip");
    const burbujas = grafico.selectAll("circle").data(datosVentas).join("circle")
        .attr("cx", d => escalaX(d.ventas))
        .attr("cy", d => escalaY(d.ingresos))
        .attr("r", d => escalaRadio(d.ingresos))
        .attr("fill", d => colores[d.producto] || "#64748b")
        .attr("fill-opacity", 0.8).attr("stroke", "#ffffff")
        .attr("stroke-width", 2).style("cursor", "pointer");

    burbujas.transition().duration(700).attr("r", d => escalaRadio(d.ingresos));
    burbujas
        .on("mouseover", function(event, d) {
            d3.select(this).attr("stroke", "#172554").attr("stroke-width", 3);
            if (!tooltip.empty()) {
                tooltip.style("display", "block").text(
                    `${d.producto} | Mes: ${d.mes} | Ventas: ${d.ventas} | Ingresos: $${d.ingresos.toLocaleString("es-MX")} | Precio: $${d.precio.toLocaleString("es-MX")}`
                );
            }
        })
        .on("mousemove", function(event) {
            if (!tooltip.empty()) {
                tooltip.style("left", `${event.pageX + 15}px`).style("top", `${event.pageY + 15}px`);
            }
        })
        .on("mouseout", function() {
            d3.select(this).attr("stroke", "#ffffff").attr("stroke-width", 2);
            if (!tooltip.empty()) tooltip.style("display", "none");
        });

    const productos = [...new Set(datosVentas.map(d => d.producto))];
    const leyenda = svg.append("g").attr("transform", `translate(${margen.left},${alto - 12})`);
    productos.forEach((producto, indice) => {
        const elemento = leyenda.append("g").attr("transform", `translate(${indice * 145},0)`);
        elemento.append("circle").attr("r", 6).attr("fill", colores[producto] || "#64748b");
        elemento.append("text").attr("x", 11).attr("y", 4).attr("font-size", 11)
            .attr("fill", "#334155").text(producto);
    });
}

function actualizarResumen() {
    const totalVentas = datosVentas.reduce((suma, dato) => suma + dato.ventas, 0);
    const totalIngresos = datosVentas.reduce((suma, dato) => suma + dato.ingresos, 0);
    const productos = new Set(datosVentas.map(dato => dato.producto));
    const elementoProductos = document.getElementById("totalProductos");
    const elementoVentas = document.getElementById("totalVentas");
    const elementoIngresos = document.getElementById("totalIngresos");

    if (elementoProductos) elementoProductos.textContent = productos.size;
    if (elementoVentas) elementoVentas.textContent = totalVentas.toLocaleString("es-MX");
    if (elementoIngresos) elementoIngresos.textContent = `$${totalIngresos.toLocaleString("es-MX")}`;
}

async function actualizarDashboard() {
    const boton = document.getElementById("actualizarBtn");
    if (boton) {
        boton.disabled = true;
        boton.textContent = "Actualizando...";
    }

    try {
        datosVentas = await cargarDatos();
        dibujarGoogle();
        dibujarD3();
        actualizarResumen();
        mostrarError("");
    } catch (error) {
        console.error("Error al actualizar el dashboard:", error);
        mostrarError("No se pudieron actualizar los datos. Revisa el servidor y vuelve a intentarlo.");
    } finally {
        if (boton) {
            boton.disabled = false;
            boton.textContent = "Actualizar datos";
        }
    }
}
async function actualizarDashboard() {
    const boton = document.getElementById("actualizarBtn");

    if (boton) {
        boton.disabled = true;
        boton.textContent = "Actualizando...";
    }

    try {
        // Cargar nuevamente los datos originales del JSON
        const datosOriginales = await cargarDatos();

        // Simular pequeños cambios en las ventas
        datosVentas = datosOriginales.map(d => {
            const ventasActuales = Number(d.ventas) || 0;
            const precio = Number(d.precio) || 0;
            const nuevasVentas = Math.max(
                0,
                Math.round(ventasActuales * (0.95 + Math.random() * 0.10))
            );

            return {
                ...d,
                ventas: nuevasVentas,
                ingresos: nuevasVentas * precio
            };
        });

        // Actualizar los gráficos y el resumen
        dibujarGoogle();
        dibujarD3();
        actualizarResumen();
        mostrarError("");
    } catch (error) {
        console.error("Error al actualizar el dashboard:", error);
        mostrarError("No se pudieron actualizar los datos. Revisa la consola.");
    } finally {
        if (boton) {
            boton.disabled = false;
            boton.textContent = "⟳ Actualizar datos";
        }
    }
}
document.addEventListener("DOMContentLoaded", () => {
    const boton = document.getElementById("actualizarBtn");
    if (boton) boton.addEventListener("click", actualizarDashboard);
});

window.addEventListener("resize", () => {
    if (datosVentas.length > 0) {
        dibujarGoogle();
        dibujarD3();
    }
});
