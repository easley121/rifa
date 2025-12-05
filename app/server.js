/**
 * Servidor principal para el sistema de rifas
 * Sistema de rifas benéficas con autenticación y gestión de boletos
 */

require('dotenv').config();
const express = require('express');
const session = require('express-session');
const path = require('path');
const helmet = require('helmet');
const morgan = require('morgan');
const cors = require('cors');

// Importar módulos internos
const database = require('./database');
const routes = require('./routes');

const app = express();
const PORT = process.env.PORT || 3000;

// ================================
// CONFIGURACIÓN DE SEGURIDAD
// ================================

// Helmet para seguridad HTTP
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            scriptSrc: ["'self'", "'unsafe-inline'"],
            imgSrc: ["'self'", "data:", "https:"]
        }
    }
}));

// CORS para peticiones del frontend
app.use(cors({
    origin: process.env.NODE_ENV === 'production' ? 
        ['https://rifas.nekorp.space'] : 
        ['http://localhost:3000', 'http://127.0.0.1:3000'],
    credentials: true
}));

// ================================
// MIDDLEWARES
// ================================

// Logging de peticiones HTTP
app.use(morgan('combined'));

// Parseo de datos
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Avisar a Express que confíe en el proxy (Traefik)
app.set('trust proxy', 1);

// Configuración de sesiones
app.use(session({
    secret: process.env.SESSION_SECRET || 'rifas-secret-key-change-in-production',
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: process.env.NODE_ENV === 'production', // HTTPS en producción
        httpOnly: true,
        maxAge: 24 * 60 * 60 * 1000 // 24 horas
    }
}));

// Archivos estáticos
app.use(express.static(path.join(__dirname, 'public')));

// ================================
// MIDDLEWARE DE AUTENTICACIÓN
// ================================

// Middleware para verificar si el usuario está logueado
const requireAuth = (req, res, next) => {
    if (req.session && req.session.user) {
        return next();
    } else {
        return res.status(401).json({ 
            success: false, 
            message: 'Acceso denegado. Inicie sesión.' 
        });
    }
};

// Middleware para verificar rol de administrador
const requireAdmin = (req, res, next) => {
    if (req.session && req.session.user && req.session.user.rol === 'admin') {
        return next();
    } else {
        return res.status(403).json({ 
            success: false, 
            message: 'Acceso denegado. Se requieren permisos de administrador.' 
        });
    }
};

// ================================
// RUTAS
// ================================

// Rutas principales
app.use('/api', routes);

// Ruta de health check para Docker
app.get('/health', (req, res) => {
    res.status(200).json({ 
        status: 'OK', 
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        environment: process.env.NODE_ENV || 'development'
    });
});

// Ruta principal - página de inicio
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Ruta de administración
app.get('/admin', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// Ruta de consulta de boletos
app.get('/consulta', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'consulta.html'));
});

app.get('/reglas', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'reglas.html'));
});

// ================================
// MANEJO DE ERRORES
// ================================

// Middleware para manejo de errores 404
app.use('*', (req, res) => {
    res.status(404).json({
        success: false,
        message: 'Ruta no encontrada',
        path: req.originalUrl
    });
});

// Middleware global de manejo de errores
app.use((error, req, res, next) => {
    console.error('Error no manejado:', error);
    
    // Log del error para depuración
    const errorLog = {
        timestamp: new Date().toISOString(),
        error: error.message,
        stack: error.stack,
        url: req.url,
        method: req.method,
        ip: req.ip,
        userAgent: req.get('User-Agent')
    };
    
    console.error('Error detallado:', JSON.stringify(errorLog, null, 2));
    
    res.status(500).json({
        success: false,
        message: process.env.NODE_ENV === 'production' ? 
            'Error interno del servidor' : 
            error.message
    });
});

// ================================
// INICIALIZACIÓN DEL SERVIDOR
// ================================

// Función para inicializar la aplicación
async function initializeApp() {
    try {
        // Probar conexión a la base de datos
        console.log('🔄 Probando conexión a la base de datos...');
        await database.testConnection();
        console.log('✅ Conexión a la base de datos exitosa');
        
        // Iniciar servidor
        app.listen(PORT, '0.0.0.0', () => {
            console.log('🚀 Servidor iniciado exitosamente');
            console.log(`📍 Servidor corriendo en puerto ${PORT}`);
            console.log(`🌐 Ambiente: ${process.env.NODE_ENV || 'development'}`);
            console.log(`💾 Base de datos: ${process.env.DB_NAME}@${process.env.DB_HOST}:${process.env.DB_PORT}`);
            console.log(`⏰ Iniciado: ${new Date().toISOString()}`);
            
            // Información adicional en desarrollo
            if (process.env.NODE_ENV !== 'production') {
                console.log('\n📋 Rutas disponibles:');
                console.log('   🏠 Página principal: /');
                console.log('   👤 Panel admin: /admin');
                console.log('   🔍 Consulta boletos: /consulta');
                console.log('   📊 API: /api/*');
                console.log('   ❤️  Health check: /health\n');
            }
        });
        
    } catch (error) {
        console.error('❌ Error al inicializar la aplicación:', error.message);
        console.error('🔧 Detalles del error:', error);
        
        // Reintentar conexión después de 5 segundos
        console.log('🔄 Reintentando conexión en 5 segundos...');
        setTimeout(initializeApp, 5000);
    }
}

// ================================
// MANEJO DE SEÑALES DEL SISTEMA
// ================================

// Manejo graceful shutdown
process.on('SIGTERM', async () => {
    console.log('📴 Recibida señal SIGTERM. Cerrando servidor...');
    await database.closeConnection();
    process.exit(0);
});

process.on('SIGINT', async () => {
    console.log('📴 Recibida señal SIGINT. Cerrando servidor...');
    await database.closeConnection();
    process.exit(0);
});

// Manejo de errores no capturados
process.on('unhandledRejection', (reason, promise) => {
    console.error('❌ Promesa rechazada no manejada:', promise, 'razón:', reason);
});

process.on('uncaughtException', (error) => {
    console.error('❌ Excepción no capturada:', error);
    process.exit(1);
});

// ================================
// INICIAR APLICACIÓN
// ================================

// Exportar app para testing (opcional)
module.exports = app;

// Inicializar solo si es el módulo principal
if (require.main === module) {
    initializeApp();
}
