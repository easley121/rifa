/**
 * Rutas de la API para el sistema de rifas
 * Maneja todas las rutas de autenticación, compradores, boletos y administración
 */

const express = require('express');
const bcrypt = require('bcrypt');
const database = require('./database');

const router = express.Router();

// ================================
// MIDDLEWARES DE AUTENTICACIÓN
// ================================

// Middleware para verificar autenticación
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
// RUTAS DE AUTENTICACIÓN
// ================================

/**
 * POST /api/login - Iniciar sesión
 */
router.post('/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        
        if (!username || !password) {
            return res.status(400).json({
                success: false,
                message: 'Usuario y contraseña son requeridos'
            });
        }
        
        const user = await database.authenticateUser(username, password);
        
        if (user) {
            req.session.user = user;
            res.json({
                success: true,
                message: 'Inicio de sesión exitoso',
                user: {
                    id: user.id,
                    username: user.username,
                    nombre: user.nombre,
                    rol: user.rol
                }
            });
        } else {
            res.status(401).json({
                success: false,
                message: 'Usuario o contraseña incorrectos'
            });
        }
    } catch (error) {
        console.error('Error en login:', error);
        res.status(500).json({
            success: false,
            message: 'Error interno del servidor'
        });
    }
});

/**
 * POST /api/logout - Cerrar sesión
 */
router.post('/logout', (req, res) => {
    req.session.destroy((error) => {
        if (error) {
            console.error('Error cerrando sesión:', error);
            return res.status(500).json({
                success: false,
                message: 'Error cerrando sesión'
            });
        }
        res.json({
            success: true,
            message: 'Sesión cerrada exitosamente'
        });
    });
});

/**
 * AGREGAR NUEVA RUTA - Línea ~150 (después de POST /api/logout)
 * Endpoint para buscar comprador por teléfono (PROBLEMA 1)
 */
router.post('/comprador/buscar', requireAuth, async (req, res) => {
    try {
        const { telefono } = req.body;
        
        if (!telefono) {
            return res.status(400).json({
                success: false,
                message: 'El teléfono es requerido'
            });
        }
        
        // NUEVO: Buscar comprador por teléfono usando la función agregada en database.js
        const comprador = await database.getCompradorByTelefono(telefono);
        
        if (!comprador) {
            return res.status(404).json({
                success: false,
                message: 'Comprador no encontrado'
            });
        }
        
        // NUEVO: Respuesta exitosa con datos del comprador encontrado
        res.json({
            success: true,
            message: 'Comprador encontrado',
            data: comprador
        });
        
    } catch (error) {
        console.error('Error buscando comprador:', error);
        res.status(500).json({
            success: false,
            message: 'Error interno del servidor'
        });
    }
});


/**
 * GET /api/session - Verificar sesión activa
 */
router.get('/session', (req, res) => {
    if (req.session && req.session.user) {
        res.json({
            success: true,
            user: req.session.user
        });
    } else {
        res.status(401).json({
            success: false,
            message: 'No hay sesión activa'
        });
    }
});

// ================================
// RUTAS PÚBLICAS
// ================================

/**
 * GET /api/estadisticas - Obtener estadísticas públicas
 */
router.get('/estadisticas', async (req, res) => {
    try {
        const estadisticas = await database.getEstadisticas();
        
        // Solo enviar información pública
        res.json({
            success: true,
            data: {
                boletos_vendidos: estadisticas.boletos_vendidos || 0,
                meta_boletos: estadisticas.meta_boletos || 200,
                porcentaje_vendido: Math.round(((estadisticas.boletos_vendidos || 0) / (estadisticas.meta_boletos || 200)) * 100),
                nombre_sorteo: estadisticas.nombre_sorteo || 'Rifa Benéfica',
                descripcion_sorteo: estadisticas.descripcion_sorteo || 'Rifa con causa benéfica',
                fecha_sorteo: estadisticas.fecha_sorteo,
                numero_ganador: estadisticas.numero_ganador,
                estado_sorteo: estadisticas.estado_sorteo || 'activo'
            }
        });
    } catch (error) {
        console.error('Error obteniendo estadísticas:', error);
        res.status(500).json({
            success: false,
            message: 'Error obteniendo estadísticas'
        });
    }
});

/**
 * MODIFICAR RUTA EXISTENTE: POST /api/consulta
 * Reemplazar la función completa (línea ~230 aproximadamente)
 */
router.post('/consulta', async (req, res) => {
    try {
        // CAMBIO: Ahora recibir teléfono en lugar de compradorId
        const { telefono } = req.body;
        
        if (!telefono) {
            return res.status(400).json({
                success: false,
                message: 'Número telefónico es requerido'
            });
        }
        
        // NUEVO: Validar formato de teléfono (10 dígitos)
        const telefonoLimpio = telefono.toString().replace(/\D/g, ''); // Remover caracteres no numéricos
        if (telefonoLimpio.length !== 10) {
            return res.status(400).json({
                success: false,
                message: 'El número telefónico debe tener exactamente 10 dígitos'
            });
        }
        
        // CAMBIO: Usar nueva función para buscar por teléfono
        const resultado = await database.getBoletosByTelefono(telefonoLimpio);
        
        if (!resultado) {
            return res.status(404).json({
                success: false,
                message: 'No se encontró ningún comprador con ese número telefónico'
            });
        }
        
        // Respuesta con la misma estructura que antes
        res.json({
            success: true,
            data: {
                comprador: {
                    id: resultado.comprador.id, // Mantener ID para compatibilidad
                    nombre: resultado.comprador.nombre,
                    alias: resultado.comprador.alias,
                    telefono: resultado.comprador.telefono
                },
                boletos: resultado.boletos.map(boleto => ({
                    numero: boleto.numero,
                    fecha_venta: boleto.fecha_venta,
                    precio: boleto.precio
                })),
                total_boletos: resultado.boletos.length,
                total_pagado: resultado.boletos.reduce((sum, b) => sum + parseFloat(b.precio), 0)
            }
        });
    } catch (error) {
        console.error('Error en consulta por teléfono:', error);
        res.status(500).json({
            success: false,
            message: 'Error consultando boletos'
        });
    }
});

/**
 * GET /api/ganador - Obtener información del ganador (si existe)
 */
router.get('/ganador', async (req, res) => {
    try {
        const ganador = await database.getGanador();
        
        if (ganador) {
            res.json({
                success: true,
                data: {
                    numero_ganador: ganador.numero_ganador,
                    nombre_mostrar: ganador.comprador_alias || ganador.comprador_nombre,
                    fecha_sorteo: ganador.fecha_sorteo
                }
            });
        } else {
            res.json({
                success: true,
                data: null,
                message: 'Aún no se ha anunciado el ganador'
            });
        }
    } catch (error) {
        console.error('Error obteniendo ganador:', error);
        res.status(500).json({
            success: false,
            message: 'Error obteniendo información del ganador'
        });
    }
});

// ================================
// RUTAS PROTEGIDAS - VENDEDORES
// ================================

/**
 * POST /api/comprador - Crear nuevo comprador
 */
router.post('/comprador', requireAuth, async (req, res) => {
    try {
        const { nombre, telefono, correo, alias } = req.body;
        
        if (!nombre || !telefono) {
            return res.status(400).json({
                success: false,
                message: 'Nombre y teléfono son requeridos'
            });
        }
        
        const comprador = await database.createComprador({
            nombre,
            telefono,
            correo,
            alias
        });
        
        res.json({
            success: true,
            message: 'Comprador registrado exitosamente',
            data: comprador
        });
    } catch (error) {
        console.error('Error creando comprador:', error);
        res.status(500).json({
            success: false,
            message: 'Error registrando comprador'
        });
    }
});

/**
 * POST /api/boleto - Vender nuevo boleto
 */
router.post('/boleto', requireAuth, async (req, res) => {
    try {
        const { numero, comprador_id, precio, notas } = req.body;
        
        if (!numero || !comprador_id) {
            return res.status(400).json({
                success: false,
                message: 'Número y comprador son requeridos'
            });
        }
        
        // Validar formato del número (4 dígitos)
        const numeroStr = numero.toString().padStart(4, '0');
        if (!/^\d{4}$/.test(numeroStr)) {
            return res.status(400).json({
                success: false,
                message: 'El número debe ser de 4 dígitos (0001-9999)'
            });
        }
        
        // Verificar disponibilidad
        const disponible = await database.isNumeroDisponible(numeroStr);
        if (!disponible) {
            return res.status(400).json({
                success: false,
                message: `El número ${numeroStr} ya está ocupado`
            });
        }
        
        // Crear boleto
        const boleto = await database.createBoleto({
            numero: numeroStr,
            comprador_id,
            vendedor_id: req.session.user.id,
            precio: precio || 500,
            notas
        });
        
        res.json({
            success: true,
            message: `¡Gracias por tu apoyo! Tu boleto ${numeroStr} ha sido registrado exitosamente. Tu ID de comprador es ${comprador_id}.`,
            data: {
                boleto_id: boleto.id,
                numero: boleto.numero,
                comprador_id: comprador_id,
                fecha_venta: boleto.fecha_venta
            }
        });
    } catch (error) {
        console.error('Error creando boleto:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Error registrando boleto'
        });
    }
});

/**
 * POST /api/verificar-numero - Verificar disponibilidad de un número
 */
router.post('/verificar-numero', requireAuth, async (req, res) => {
    try {
        const { numero } = req.body;
        
        if (!numero) {
            return res.status(400).json({
                success: false,
                message: 'Número es requerido'
            });
        }
        
        const numeroStr = numero.toString().padStart(4, '0');
        const disponible = await database.isNumeroDisponible(numeroStr);
        
        res.json({
            success: true,
            data: {
                numero: numeroStr,
                disponible
            }
        });
    } catch (error) {
        console.error('Error verificando número:', error);
        res.status(500).json({
            success: false,
            message: 'Error verificando disponibilidad'
        });
    }
});

// ================================
// RUTAS PROTEGIDAS - ADMIN
// ================================

/**
 * GET /api/admin/boletos - Obtener todos los boletos (solo admin)
 */
router.get('/admin/boletos', requireAuth, requireAdmin, async (req, res) => {
    try {
        const boletos = await database.getAllBoletos();
        res.json({
            success: true,
            data: boletos
        });
    } catch (error) {
        console.error('Error obteniendo boletos:', error);
        res.status(500).json({
            success: false,
            message: 'Error obteniendo boletos'
        });
    }
});

/**
 * GET /api/admin/compradores - Obtener todos los compradores (solo admin)
 */
router.get('/admin/compradores', requireAuth, requireAdmin, async (req, res) => {
    try {
        const compradores = await database.getCompradores();
        res.json({
            success: true,
            data: compradores
        });
    } catch (error) {
        console.error('Error obteniendo compradores:', error);
        res.status(500).json({
            success: false,
            message: 'Error obteniendo compradores'
        });
    }
});

/**
 * GET /api/admin/estadisticas-completas - Estadísticas completas para admin
 */
router.get('/admin/estadisticas-completas', requireAuth, requireAdmin, async (req, res) => {
    try {
        const estadisticas = await database.getEstadisticas();
        res.json({
            success: true,
            data: estadisticas
        });
    } catch (error) {
        console.error('Error obteniendo estadísticas completas:', error);
        res.status(500).json({
            success: false,
            message: 'Error obteniendo estadísticas'
        });
    }
});

/**
 * POST /api/admin/numero-ganador - Establecer número ganador (solo admin)
 */
router.post('/admin/numero-ganador', requireAuth, requireAdmin, async (req, res) => {
    try {
        const { numero } = req.body;
        
        if (!numero) {
            return res.status(400).json({
                success: false,
                message: 'Número ganador es requerido'
            });
        }
        
        const numeroStr = numero.toString().padStart(4, '0');
        
        await database.updateNumeroGanador(numeroStr, req.session.user.id);
        
        res.json({
            success: true,
            message: `Número ganador ${numeroStr} establecido exitosamente`
        });
    } catch (error) {
        console.error('Error estableciendo número ganador:', error);
        res.status(500).json({
            success: false,
            message: 'Error estableciendo número ganador'
        });
    }
});

/**
 * GET /api/admin/usuarios - Obtener todos los usuarios (solo admin)
 */
router.get('/admin/usuarios', requireAuth, requireAdmin, async (req, res) => {
    try {
        const usuarios = await database.getUsers();
        res.json({
            success: true,
            data: usuarios
        });
    } catch (error) {
        console.error('Error obteniendo usuarios:', error);
        res.status(500).json({
            success: false,
            message: 'Error obteniendo usuarios'
        });
    }
});

// ================================
// EXPORTAR ROUTER
// ================================

module.exports = router;
