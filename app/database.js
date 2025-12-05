/**
 * Módulo de conexión y operaciones con PostgreSQL
 * Maneja todas las operaciones CRUD para el sistema de rifas
 */

const { Pool } = require('pg');

// ================================
// CONFIGURACIÓN DE CONEXIÓN
// ================================

const pool = new Pool({
    host: process.env.DB_HOST || 'db',
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME || 'rifa',
    user: process.env.DB_USER || 'Neko',
    password: process.env.DB_PASSWORD,
    max: 20, // máximo número de conexiones en el pool
    idleTimeoutMillis: 30000, // cerrar conexiones inactivas después de 30s
    connectionTimeoutMillis: 2000, // tiempo máximo de espera para conectar
});

// ================================
// FUNCIONES DE CONEXIÓN
// ================================

/**
 * Probar conexión a la base de datos
 */
async function testConnection() {
    try {
        const client = await pool.connect();
        const result = await client.query('SELECT NOW() as timestamp');
        console.log('🔗 Conexión DB exitosa:', result.rows[0].timestamp);
        client.release();
        return true;
    } catch (error) {
        console.error('❌ Error de conexión DB:', error.message);
        throw error;
    }
}

/**
 * Cerrar pool de conexiones
 */
async function closeConnection() {
    try {
        await pool.end();
        console.log('🔌 Pool de conexiones cerrado');
    } catch (error) {
        console.error('❌ Error cerrando conexiones:', error.message);
    }
}

// ================================
// FUNCIONES DE USUARIOS
// ================================

/**
 * Autenticar usuario
 */
async function authenticateUser(username, password) {
    try {
        const result = await pool.query(
            'SELECT id, username, password_hash, nombre, rol FROM usuarios WHERE username = $1 AND activo = true',
            [username]
        );
        
        if (result.rows.length === 0) {
            return null;
        }
        
        const user = result.rows[0];
        const bcrypt = require('bcrypt');
        const isValid = await bcrypt.compare(password, user.password_hash);
        
        if (isValid) {
            // Actualizar último acceso
            await pool.query(
                'UPDATE usuarios SET ultimo_acceso = NOW() WHERE id = $1',
                [user.id]
            );
            
            // No devolver el hash de la contraseña
            delete user.password_hash;
            return user;
        }
        
        return null;
    } catch (error) {
        console.error('Error en authenticateUser:', error);
        throw error;
    }
}

/**
 * Obtener todos los usuarios
 */
async function getUsers() {
    try {
        const result = await pool.query(
            'SELECT id, username, nombre, rol, activo, fecha_creacion, ultimo_acceso FROM usuarios ORDER BY fecha_creacion DESC'
        );
        return result.rows;
    } catch (error) {
        console.error('Error en getUsers:', error);
        throw error;
    }
}

// ================================
// FUNCIONES DE COMPRADORES
// ================================

/**
 * Crear nuevo comprador
 */
async function createComprador(datos) {
    try {
        const { nombre, telefono, correo, alias } = datos;
        const result = await pool.query(
            'INSERT INTO compradores (nombre, telefono, correo, alias) VALUES ($1, $2, $3, $4) RETURNING *',
            [nombre, telefono, correo || null, alias || null]
        );
        return result.rows[0];
    } catch (error) {
        console.error('Error en createComprador:', error);
        throw error;
    }
}

/**
 * Buscar comprador por ID
 */
async function getCompradorById(id) {
    try {
        const result = await pool.query(
            'SELECT * FROM compradores WHERE id = $1',
            [id]
        );
        return result.rows[0] || null;
    } catch (error) {
        console.error('Error en getCompradorById:', error);
        throw error;
    }
}

/**
 * AGREGAR NUEVA FUNCIÓN - Línea ~150 (después de getCompradorById)
 * Buscar comprador por teléfono para reutilizar compradores existentes
 */
async function getCompradorByTelefono(telefono) {
    try {
        const result = await pool.query(
            'SELECT id, nombre, telefono, correo, alias, fecha_registro FROM compradores WHERE telefono = $1',
            [telefono]
        );
        return result.rows[0] || null;
    } catch (error) {
        console.error('Error en getCompradorByTelefono:', error);
        throw error;
    }
}

/**
 * MODIFICAR FUNCIÓN EXISTENTE - Línea ~170 (reemplazar getCompradores)
 * Corregir problema con el campo deleted_at que no existe en tu esquema
 */
async function getCompradores() {
    try {
        // CAMBIO: Usar 'activo' en lugar de 'deleted_at IS NULL' 
        // porque según tu esquema no tienes campo deleted_at
        const result = await pool.query(`
            SELECT 
                c.id,
                c.nombre,
                c.telefono,
                c.correo,
                c.alias,
                c.fecha_registro,
                COUNT(b.id) as total_boletos,
                COALESCE(SUM(b.precio), 0) as total_gastado
            FROM compradores c
            LEFT JOIN boletos b ON c.id = b.comprador_id AND b.activo = true
            GROUP BY c.id, c.nombre, c.telefono, c.correo, c.alias, c.fecha_registro
            ORDER BY c.fecha_registro DESC
        `);
        return result.rows;
    } catch (error) {
        console.error('Error en getCompradores:', error);
        throw error;
    }
}
    

// ================================
// FUNCIONES DE BOLETOS
// ================================

/**
 * Verificar si un número está disponible
 */
async function isNumeroDisponible(numero) {
    try {
        const result = await pool.query(
            'SELECT COUNT(*) as count FROM boletos WHERE numero = $1 AND activo = true',
            [numero.padStart(4, '0')]
        );
        return parseInt(result.rows[0].count) === 0;
    } catch (error) {
        console.error('Error en isNumeroDisponible:', error);
        throw error;
    }
}

/**
 * Crear nuevo boleto
 */
async function createBoleto(datos) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        
        const { numero, comprador_id, vendedor_id, precio = 500, notas } = datos;
        const numeroFormatted = numero.padStart(4, '0');
        
        // Verificar que el número esté disponible
        const disponible = await isNumeroDisponible(numeroFormatted);
        if (!disponible) {
            throw new Error(`El número ${numeroFormatted} ya está ocupado`);
        }
        
        // Insertar boleto
        const result = await client.query(
            'INSERT INTO boletos (numero, comprador_id, vendedor_id, precio, notas) VALUES ($1, $2, $3, $4, $5) RETURNING *',
            [numeroFormatted, comprador_id, vendedor_id, precio, notas]
        );
        
        // Registrar en auditoría
        await client.query(
            'INSERT INTO auditoria (tabla, operacion, registro_id, usuario_id, datos_nuevos, comentario) VALUES ($1, $2, $3, $4, $5, $6)',
            ['boletos', 'INSERT', result.rows[0].id, vendedor_id, JSON.stringify(result.rows[0]), `Boleto ${numeroFormatted} vendido`]
        );
        
        await client.query('COMMIT');
        return result.rows[0];
    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Error en createBoleto:', error);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Obtener boletos de un comprador
 */
async function getBoletosByComprador(compradorId) {
    try {
        const result = await pool.query(`
            SELECT b.*, u.nombre as vendedor_nombre 
            FROM boletos b 
            JOIN usuarios u ON b.vendedor_id = u.id 
            WHERE b.comprador_id = $1 AND b.activo = true 
            ORDER BY b.fecha_venta DESC
        `, [compradorId]);
        return result.rows;
    } catch (error) {
        console.error('Error en getBoletosByComprador:', error);
        throw error;
    }
}

/**
 * NUEVA FUNCIÓN: Obtener boletos por número telefónico del comprador
 * Agregar después de la función getBoletosByComprador (línea ~280)
 */
async function getBoletosByTelefono(telefono) {
    try {
        // Buscar comprador por teléfono y obtener sus boletos
        const result = await pool.query(`
            SELECT 
                c.id as comprador_id,
                c.nombre as comprador_nombre,
                c.telefono as comprador_telefono,
                c.correo as comprador_correo,
                c.alias as comprador_alias,
                c.fecha_registro,
                b.id as boleto_id,
                b.numero,
                b.precio,
                b.fecha_venta,
                u.nombre as vendedor_nombre
            FROM compradores c
            LEFT JOIN boletos b ON c.id = b.comprador_id AND b.activo = true
            LEFT JOIN usuarios u ON b.vendedor_id = u.id
            WHERE c.telefono = $1
            ORDER BY b.fecha_venta DESC
        `, [telefono]);
        
        if (result.rows.length === 0) {
            return null; // No se encontró comprador con ese teléfono
        }
        
        // Organizar datos: comprador + boletos
        const comprador = {
            id: result.rows[0].comprador_id,
            nombre: result.rows[0].comprador_nombre,
            telefono: result.rows[0].comprador_telefono,
            correo: result.rows[0].comprador_correo,
            alias: result.rows[0].comprador_alias,
            fecha_registro: result.rows[0].fecha_registro
        };
        
        // Filtrar boletos (pueden estar vacíos si no tiene boletos)
        const boletos = result.rows
            .filter(row => row.boleto_id !== null)
            .map(row => ({
                id: row.boleto_id,
                numero: row.numero,
                precio: row.precio,
                fecha_venta: row.fecha_venta,
                vendedor_nombre: row.vendedor_nombre
            }));
        
        return {
            comprador,
            boletos
        };
    } catch (error) {
        console.error('Error en getBoletosByTelefono:', error);
        throw error;
    }
}

/**
 * Obtener todos los boletos con información completa
 */
async function getAllBoletos() {
    try {
        const result = await pool.query(`
            SELECT 
                b.id, b.numero, b.precio, b.fecha_venta, b.activo, b.notas,
                c.nombre as comprador_nombre, c.telefono as comprador_telefono, 
                c.alias as comprador_alias,
                u.nombre as vendedor_nombre
            FROM boletos b
            JOIN compradores c ON b.comprador_id = c.id
            JOIN usuarios u ON b.vendedor_id = u.id
            WHERE b.activo = true
            ORDER BY b.fecha_venta DESC
        `);
        return result.rows;
    } catch (error) {
        console.error('Error en getAllBoletos:', error);
        throw error;
    }
}

/**
 * Obtener estadísticas generales
 */
async function getEstadisticas() {
    try {
        const result = await pool.query(`
            SELECT 
                COUNT(b.id) as boletos_vendidos,
                SUM(b.precio) as total_recaudado,
                COUNT(DISTINCT b.comprador_id) as total_compradores,
                sc.total_boletos as meta_boletos,
                sc.precio_boleto as precio_unitario,
                sc.nombre as nombre_sorteo,
                sc.descripcion as descripcion_sorteo,
                sc.fecha_sorteo,
                sc.numero_ganador,
                sc.estado as estado_sorteo
            FROM sorteo_config sc
            CROSS JOIN (
                SELECT * FROM boletos WHERE activo = true
            ) b
            GROUP BY sc.id, sc.total_boletos, sc.precio_boleto, sc.nombre, 
                     sc.descripcion, sc.fecha_sorteo, sc.numero_ganador, sc.estado
        `);
        
        if (result.rows.length === 0) {
            // Si no hay boletos vendidos, obtener solo la configuración
            const configResult = await pool.query('SELECT * FROM sorteo_config LIMIT 1');
            const config = configResult.rows[0];
            return {
                boletos_vendidos: 0,
                total_recaudado: 0,
                total_compradores: 0,
                meta_boletos: config.total_boletos,
                precio_unitario: config.precio_boleto,
                nombre_sorteo: config.nombre,
                descripcion_sorteo: config.descripcion,
                fecha_sorteo: config.fecha_sorteo,
                numero_ganador: config.numero_ganador,
                estado_sorteo: config.estado
            };
        }
        
        return result.rows[0];
    } catch (error) {
        console.error('Error en getEstadisticas:', error);
        throw error;
    }
}

/**
 * Actualizar número ganador
 */
async function updateNumeroGanador(numero, usuarioId) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        
        const numeroFormatted = numero.padStart(4, '0');
        
        await client.query(
            'UPDATE sorteo_config SET numero_ganador = $1, estado = $2 WHERE id = 1',
            [numeroFormatted, 'finalizado']
        );
        
        // Registrar en auditoría
        await client.query(
            'INSERT INTO auditoria (tabla, operacion, registro_id, usuario_id, datos_nuevos, comentario) VALUES ($1, $2, $3, $4, $5, $6)',
            ['sorteo_config', 'UPDATE', 1, usuarioId, JSON.stringify({ numero_ganador: numeroFormatted }), 'Número ganador actualizado']
        );
        
        await client.query('COMMIT');
        return true;
    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Error en updateNumeroGanador:', error);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Obtener información del ganador
 */
async function getGanador() {
    try {
        const result = await pool.query(`
            SELECT 
                b.numero,
                c.nombre as comprador_nombre,
                c.alias as comprador_alias,
                c.telefono as comprador_telefono,
                sc.numero_ganador,
                sc.fecha_sorteo
            FROM sorteo_config sc
            LEFT JOIN boletos b ON b.numero = sc.numero_ganador AND b.activo = true
            LEFT JOIN compradores c ON b.comprador_id = c.id
            WHERE sc.numero_ganador IS NOT NULL
            LIMIT 1
        `);
        
        return result.rows[0] || null;
    } catch (error) {
        console.error('Error en getGanador:', error);
        throw error;
    }
}

// ================================
// EXPORTAR FUNCIONES
// ================================

module.exports = {
    // Conexión
    testConnection,
    closeConnection,
    
    // Usuarios
    authenticateUser,
    getUsers,
    
    // Compradores
    createComprador,
    getCompradorById,
    getCompradorByTelefono, // Ya está esta línea según tu código
    getCompradores,
    
    // Boletos
    isNumeroDisponible,
    createBoleto,
    getBoletosByComprador,
    getBoletosByTelefono, // AGREGAR ESTA LÍNEA AQUÍ (con coma al final)
    getAllBoletos,
    getEstadisticas,
    updateNumeroGanador,
    getGanador
};
