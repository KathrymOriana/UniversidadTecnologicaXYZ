'use strict';
require('dotenv').config();
const { createApp } = require('./app');

const port = Number(process.env.PORT) || 8080;
createApp().listen(port, () => console.log(`API Gateway y frontend en http://localhost:${port}`));
