const express = require('express');
const path = require('path');

const app = express();
const PORT = 3000;

// Servir los archivos del proyecto
app.use(express.static(__dirname));

// Ruta para consultar los datos JSON
app.get('/api/ventas', (req, res) => {
res.sendFile(path.join(__dirname, 'ventas.json'));
});

// Iniciar el servidor
app.listen(PORT, () => {
console.log(`Servidor iniciado en http://localhost:${PORT}`);
});
