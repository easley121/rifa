/**
 * admin.js - JavaScript para el panel de administración
 * Maneja autenticación, venta de boletos, gestión de datos y funciones administrativas
 */

// ================================
// VARIABLES GLOBALES
// ================================

let currentUser = null;
let isAdmin = false;
let estadisticasCache = null;
let compradoresCache = [];
let boletosCache = [];

// ================================
// UTILIDADES (Heredadas de main.js)
// ================================

/**
 * Mostrar/ocultar overlay de carga
 */
function toggleLoading(show = true) {
    const overlay = document.getElementById('loading-overlay');
    if (overlay) {
        overlay.style.display = show ? 'flex' : 'none';
    }
}

/**
 * Mostrar notificación toast
 */
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    const icon = {
        success: '✅',
        error: '❌',
        warning: '⚠️',
        info: 'ℹ️'
    };
    
    toast.innerHTML = `
        <div class="toast-icon">${icon[type] || icon.info}</div>
        <div class="toast-message">${message}</div>
        <button class="toast-close">&times;</button>
    `;
    
    container.appendChild(toast);
    
    // Auto remove after 5 seconds
    setTimeout(() => {
        if (toast.parentNode) {
            toast.parentNode.removeChild(toast);
        }
    }, 5000);
    
    // Manual close
    toast.querySelector('.toast-close').onclick = () => {
        if (toast.parentNode) {
            toast.parentNode.removeChild(toast);
        }
    };
}

/**
 * Formatear número como moneda mexicana
 */
function formatCurrency(amount) {
    return new Intl.NumberFormat('es-MX', {
        style: 'currency',
        currency: 'MXN'
    }).format(amount);
}

/**
 * Formatear fecha y hora
 */
function formatDateTime(dateString) {
    if (!dateString) return '--';
    return new Intl.DateTimeFormat('es-MX', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    }).format(new Date(dateString));
}

/**
 * Formatear fecha
 */
function formatDate(dateString) {
    if (!dateString) return '--';
    return new Intl.DateTimeFormat('es-MX', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    }).format(new Date(dateString));
}

// ================================
// API CALLS
// ================================

/**
 * Realizar petición a la API
 */
async function apiCall(endpoint, options = {}) {
    const defaultOptions = {
        headers: {
            'Content-Type': 'application/json',
        },
        credentials: 'include'
    };
    
    const finalOptions = { ...defaultOptions, ...options };
    
    try {
        const response = await fetch(`/api${endpoint}`, finalOptions);
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.message || `Error ${response.status}`);
        }
        
        return data;
    } catch (error) {
        console.error(`API Error (${endpoint}):`, error);
        throw error;
    }
}

// ================================
// AUTENTICACIÓN
// ================================

/**
 * Iniciar sesión
 */
async function login(username, password) {
    try {
        const data = await apiCall('/login', {
            method: 'POST',
            body: JSON.stringify({ username, password })
        });
        
        currentUser = data.user;
        isAdmin = data.user.rol === 'admin';
        return data;
    } catch (error) {
        throw error;
    }
}

/**
 * Cerrar sesión
 */
async function logout() {
    try {
        await apiCall('/logout', { method: 'POST' });
        currentUser = null;
        isAdmin = false;
        showLoginModal();
    } catch (error) {
        console.error('Error cerrando sesión:', error);
    }
}

/**
 * Verificar sesión activa
 */
async function checkSession() {
    try {
        const data = await apiCall('/session');
        currentUser = data.user;
        isAdmin = data.user.rol === 'admin';
        return true;
    } catch (error) {
        return false;
    }
}

/**
 * Mostrar modal de login
 */
function showLoginModal() {
    const modal = document.getElementById('login-modal');
    const adminContent = document.getElementById('admin-content');
    
    modal.style.display = 'flex';
    adminContent.style.display = 'none';
}

/**
 * Ocultar modal de login
 */
function hideLoginModal() {
    const modal = document.getElementById('login-modal');
    const adminContent = document.getElementById('admin-content');
    
    modal.style.display = 'none';
    adminContent.style.display = 'block';
    
    updateUserInterface();
}

/**
 * Manejar formulario de login
 */
function handleLoginForm() {
    const form = document.getElementById('login-form');
    
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const username = document.getElementById('username').value;
        const password = document.getElementById('password').value;
        
        if (!username || !password) {
            showToast('Usuario y contraseña son requeridos', 'warning');
            return;
        }
        
        toggleLoading(true);
        
        try {
            await login(username, password);
            hideLoginModal();
            showToast(`Bienvenido, ${currentUser.nombre}`, 'success');
            
            // Limpiar formulario
            form.reset();
        } catch (error) {
            showToast(error.message || 'Error al iniciar sesión', 'error');
        } finally {
            toggleLoading(false);
        }
    });
}

/**
 * Manejar verificación de número
 */
function handleNumeroVerification() {
    const numeroInput = document.getElementById('boleto-numero');
    const verificarBtn = document.getElementById('verificar-numero');
    const statusDiv = document.getElementById('numero-status');
    
    async function verificarNumero() {
        const numero = numeroInput.value;
        if (!numero) {
            statusDiv.innerHTML = '';
            return;
        }
        
        try {
            const data = await apiCall('/verificar-numero', {
                method: 'POST',
                body: JSON.stringify({ numero })
            });
            
            const numeroFormateado = data.data.numero;
            const disponible = data.data.disponible;
            
            if (disponible) {
                statusDiv.innerHTML = `<span class="status-available">✅ Número ${numeroFormateado} disponible</span>`;
            } else {
                statusDiv.innerHTML = `<span class="status-taken">❌ Número ${numeroFormateado} ya está ocupado</span>`;
            }
        } catch (error) {
            statusDiv.innerHTML = `<span class="status-error">❌ Error verificando número</span>`;
        }
    }
    
    verificarBtn.addEventListener('click', verificarNumero);
    numeroInput.addEventListener('input', () => {
        statusDiv.innerHTML = '';
    });
    numeroInput.addEventListener('blur', verificarNumero);
}

// ================================
// GESTIÓN DE COMPRADORES
// ================================

/**
 * NUEVO: Cargar lista de compradores (API faltante)
 * Reemplaza la función loadCompradores existente
 */
async function loadCompradores() {
    if (!isAdmin) return;
    
    try {
        // CAMBIO: Usar endpoint correcto que debe existir en el backend
        const data = await apiCall('/admin/compradores');
        compradoresCache = data.data;
        updateCompradoresTable(compradoresCache);
    } catch (error) {
        console.error('Error cargando compradores:', error);
        // NUEVO: Mostrar mensaje más específico si la API no existe
        if (error.message.includes('404')) {
            showToast('API de compradores no implementada en el backend', 'error');
        } else {
            showToast('Error cargando compradores', 'error');
        }
    }
}

/**
 * Actualizar tabla de compradores
 */
function updateCompradoresTable(compradores) {
    const tbody = document.getElementById('compradores-table-body');
    if (!tbody) return;
    
    if (compradores.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty-row">No hay compradores registrados</td></tr>';
        return;
    }
    
    tbody.innerHTML = compradores.map(comprador => `
        <tr>
            <td><strong>${comprador.id}</strong></td>
            <td>${comprador.nombre}</td>
            <td>${comprador.telefono}</td>
            <td>${comprador.alias || '--'}</td>
            <td><span class="badge">${comprador.total_boletos || 0}</span></td>
            <td>${formatDateTime(comprador.fecha_registro)}</td>
        </tr>
    `).join('');
}

// ================================
// GESTIÓN DE BOLETOS
// ================================

/**
 * CAMBIO: Modificar loadBoletos para usar el endpoint correcto
 * LÍNEA: ~470 (reemplazar función existente)
 */
async function loadBoletos() {
    if (!isAdmin) return;
    
    try {
        // VERIFICADO: Este endpoint ya existe según las APIs listadas
        const data = await apiCall('/admin/boletos');
        boletosCache = data.data;
        updateBoletosTable(boletosCache);
    } catch (error) {
        console.error('Error cargando boletos:', error);
        showToast('Error cargando boletos', 'error');
    }
}


/**
 * Actualizar tabla de boletos
 */
function updateBoletosTable(boletos) {
    const tbody = document.getElementById('boletos-table-body');
    if (!tbody) return;
    
    if (boletos.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty-row">No hay boletos vendidos</td></tr>';
        return;
    }
    
    tbody.innerHTML = boletos.map(boleto => `
        <tr>
            <td><strong>${boleto.numero}</strong></td>
            <td>${boleto.comprador_nombre}</td>
            <td>${boleto.comprador_telefono}</td>
            <td>${formatCurrency(boleto.precio)}</td>
            <td>${boleto.vendedor_nombre}</td>
            <td>${formatDateTime(boleto.fecha_venta)}</td>
        </tr>
    `).join('');
}

// ================================
// GESTIÓN DEL SORTEO
// ================================

/**
 * Cargar información del sorteo
 */
async function loadSorteoInfo() {
    if (!isAdmin) return;
    
    try {
        const data = await apiCall('/admin/estadisticas-completas');
        const stats = data.data;
        
        document.getElementById('sorteo-estado').textContent = stats.estado_sorteo || 'Activo';
        document.getElementById('sorteo-fecha').textContent = formatDate(stats.fecha_sorteo);
        document.getElementById('sorteo-ganador').textContent = stats.numero_ganador || 'No definido';
        
        // Actualizar clase del badge según estado
        const estadoBadge = document.getElementById('sorteo-estado');
        estadoBadge.className = 'badge';
        if (stats.estado_sorteo === 'finalizado') {
            estadoBadge.classList.add('badge-success');
        } else {
            estadoBadge.classList.add('badge-info');
        }
    } catch (error) {
        showToast('Error cargando información del sorteo', 'error');
    }
}

/**
 * Manejar establecimiento del ganador
 */
function handleEstablecerGanador() {
    const button = document.getElementById('establecer-ganador');
    const input = document.getElementById('numero-ganador-input');
    
    if (!button || !input) return;
    
    button.addEventListener('click', async () => {
        const numero = input.value;
        
        if (!numero) {
            showToast('Ingrese el número ganador', 'warning');
            return;
        }
        
        const confirmacion = confirm(
            `¿Está seguro de establecer el número ${numero.padStart(4, '0')} como ganador?\n\n` +
            'Esta acción finalizará el sorteo y no se puede deshacer.'
        );
        
        if (!confirmacion) return;
        
        toggleLoading(true);
        
        try {
            await apiCall('/admin/numero-ganador', {
                method: 'POST',
                body: JSON.stringify({ numero })
            });
            
            showToast('Número ganador establecido exitosamente', 'success');
            input.value = '';
            await loadSorteoInfo();
            
        } catch (error) {
            showToast(error.message || 'Error estableciendo ganador', 'error');
        } finally {
            toggleLoading(false);
        }
    });
}

// ================================
// FUNCIONES DE REFRESH
// ================================

/**
 * Manejar botones de actualización
 */
function handleRefreshButtons() {
    const refreshCompradores = document.getElementById('refresh-compradores');
    const refreshBoletos = document.getElementById('refresh-boletos');
    
    if (refreshCompradores) {
        refreshCompradores.addEventListener('click', async () => {
            refreshCompradores.textContent = 'Actualizando...';
            refreshCompradores.disabled = true;
            
            try {
                await loadCompradores();
                showToast('Lista de compradores actualizada', 'success');
            } catch (error) {
                showToast('Error actualizando compradores', 'error');
            } finally {
                refreshCompradores.textContent = 'Actualizar';
                refreshCompradores.disabled = false;
            }
        });
    }
    
    if (refreshBoletos) {
        refreshBoletos.addEventListener('click', async () => {
            refreshBoletos.textContent = 'Actualizando...';
            refreshBoletos.disabled = true;
            
            try {
                await loadBoletos();
                showToast('Lista de boletos actualizada', 'success');
            } catch (error) {
                showToast('Error actualizando boletos', 'error');
            } finally {
                refreshBoletos.textContent = 'Actualizar';
                refreshBoletos.disabled = false;
            }
        });
    }
}

// ================================
// CARGA DE DATOS INICIAL
// ================================

/**
 * CAMBIO: Asegurar que los datos se cargan al inicializar
 * LÍNEA: ~600 (modificar loadInitialData)
 */
async function loadInitialData() {
    try {
        await loadEstadisticas();
        
        // NUEVO: Pre-cargar datos de compradores y boletos si es admin
        if (isAdmin) {
            await loadCompradores();
            await loadBoletos();
        }
        
        // Actualizar estadísticas cada 60 segundos
        setInterval(loadEstadisticas, 60000);
        
    } catch (error) {
        console.error('Error cargando datos iniciales:', error);
    }
}

// ================================
// MANEJO DE LOGOUT
// ================================

/**
 * Manejar botón de logout
 */
function handleLogout() {
    const logoutBtn = document.getElementById('logout-btn');
    
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            const confirmacion = confirm('¿Está seguro de cerrar sesión?');
            if (confirmacion) {
                await logout();
                showToast('Sesión cerrada exitosamente', 'info');
            }
        });
    }
}

// ================================
// INICIALIZACIÓN
// ================================

/**
 * Inicializar la aplicación admin
 */
document.addEventListener('DOMContentLoaded', async () => {
    console.log('🚀 Inicializando panel de administración...');
    
    // Verificar sesión existente
    const hasSession = await checkSession();
    
    if (hasSession) {
        hideLoginModal();
        console.log('✅ Sesión activa encontrada');
    } else {
        showLoginModal();
        console.log('🔐 Mostrando login');
    }
    
    // Inicializar eventos
    handleLoginForm();
    handleLogout();
    initTabs();
    handleVentaForm();
    handleNumeroVerification();
    handleRefreshButtons();
    handleEstablecerGanador();
    
    // Ocultar loading inicial
    setTimeout(() => {
        toggleLoading(false);
    }, 500);
    
    console.log('✅ Panel de administración inicializado');
});

// ================================
// MANEJO DE ERRORES GLOBALES
// ================================

window.addEventListener('error', (event) => {
    console.error('Error global en admin:', event.error);
    showToast('Ocurrió un error inesperado', 'error');
});

window.addEventListener('unhandledrejection', (event) => {
    console.error('Promesa rechazada en admin:', event.reason);
    
    // Si es error de autenticación, mostrar login
    if (event.reason && event.reason.message && event.reason.message.includes('401')) {
        showLoginModal();
        showToast('Su sesión ha expirado', 'warning');
    } else {
        showToast('Error de conexión', 'error');
    }
    
    event.preventDefault();
});

// Exportar funciones útiles para debugging
if (typeof window !== 'undefined') {
    window.adminDebug = {
        currentUser,
        isAdmin,
        loadEstadisticas,
        loadCompradores,
        loadBoletos,
        showToast,
        toggleLoading
    };
}

/**
 * Actualizar interfaz según usuario
 */
function updateUserInterface() {
    const userInfo = document.getElementById('user-info');
    const adminOnlyTab = document.getElementById('admin-only-tab');
    
    if (currentUser) {
        userInfo.textContent = `${currentUser.nombre} (${currentUser.rol})`;
        
        // Mostrar u ocultar pestañas según rol
        if (isAdmin) {
            adminOnlyTab.style.display = 'block';
        } else {
            adminOnlyTab.style.display = 'none';
        }
        
        // Cargar datos iniciales
        loadInitialData();
    }
}

// ================================
// GESTIÓN DE PESTAÑAS
// ================================

/**
 * Inicializar sistema de pestañas
 */
function initTabs() {
    const tabButtons = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    
    tabButtons.forEach(button => {
        button.addEventListener('click', () => {
            const targetTab = button.getAttribute('data-tab');
            
            // Solo admin puede acceder a la pestaña de sorteo
            if (targetTab === 'sorteo' && !isAdmin) {
                showToast('Solo los administradores pueden acceder a esta sección', 'warning');
                return;
            }
            
            // Remover clase active de todos
            tabButtons.forEach(btn => btn.classList.remove('active'));
            tabContents.forEach(content => content.classList.remove('active'));
            
            // Activar pestaña seleccionada
            button.classList.add('active');
            const targetContent = document.querySelector(`[data-tab="${targetTab}"].tab-content`);
            if (targetContent) {
                targetContent.classList.add('active');
            }
            
            // Cargar datos específicos de la pestaña
            loadTabData(targetTab);
        });
    });
}

/**
 * CAMBIO: Modificar loadTabData para cargar datos al cambiar pestañas
 * LÍNEA: ~670 (reemplazar función existente)
 */
async function loadTabData(tab) {
    switch (tab) {
        case 'compradores':
            // NUEVO: Mostrar loading mientras carga
            const compradoresTable = document.getElementById('compradores-table-body');
            if (compradoresTable) {
                compradoresTable.innerHTML = '<tr><td colspan="6" class="loading-row">Cargando compradores...</td></tr>';
            }
            await loadCompradores();
            break;
        case 'boletos':
            // NUEVO: Mostrar loading mientras carga
            const boletosTable = document.getElementById('boletos-table-body');
            if (boletosTable) {
                boletosTable.innerHTML = '<tr><td colspan="6" class="loading-row">Cargando boletos...</td></tr>';
            }
            await loadBoletos();
            break;
        case 'sorteo':
            if (isAdmin) {
                await loadSorteoInfo();
            }
            break;
    }
}


// ================================
// ESTADÍSTICAS Y DASHBOARD
// ================================

/**
 * Cargar estadísticas completas
 */
async function loadEstadisticas() {
    try {
        const endpoint = isAdmin ? '/admin/estadisticas-completas' : '/estadisticas';
        const data = await apiCall(endpoint);
        estadisticasCache = data.data;
        
        updateDashboardStats(estadisticasCache);
    } catch (error) {
        showToast('Error cargando estadísticas', 'error');
    }
}

/**
 * Actualizar dashboard con estadísticas
 */
function updateDashboardStats(stats) {
    document.getElementById('admin-boletos-vendidos').textContent = stats.boletos_vendidos || 0;
    document.getElementById('admin-total-recaudado').textContent = formatCurrency(stats.total_recaudado || 0);
    document.getElementById('admin-total-compradores').textContent = stats.total_compradores || 0;
    
    const porcentaje = Math.min(((stats.boletos_vendidos || 0) / (stats.meta_boletos || 200)) * 100, 100);
    document.getElementById('admin-progreso').textContent = `${Math.round(porcentaje)}%`;
}

// ================================
// VENTA DE BOLETOS
// ================================

/**
 * CAMBIO: Modificar handleVentaForm para buscar comprador existente antes de crear uno nuevo
 * LÍNEA: ~700-750 (reemplazar función completa handleVentaForm)
 */
function handleVentaForm() {
    const form = document.getElementById('venta-form');
    
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const nombre = document.getElementById('comprador-nombre').value.trim();
        const telefono = document.getElementById('comprador-telefono').value.trim();
        const correo = document.getElementById('comprador-correo').value.trim();
        const alias = document.getElementById('comprador-alias').value.trim();
        const numero = document.getElementById('boleto-numero').value;
        const notas = document.getElementById('boleto-notas').value.trim();
        
        if (!nombre || !telefono || !numero) {
            showToast('Nombre, teléfono y número son requeridos', 'warning');
            return;
        }
        
        toggleLoading(true);
        
        try {
            // NUEVO: Buscar si ya existe un comprador con el mismo teléfono
            let compradorData;
            
            try {
                // Intentar buscar comprador existente por teléfono
                const existingComprador = await apiCall('/comprador/buscar', {
                    method: 'POST',
                    body: JSON.stringify({ telefono })
                });
                
                if (existingComprador.success && existingComprador.data) {
                    // NUEVO: Comprador encontrado, usar el existente
                    compradorData = existingComprador;
                    showToast(`Comprador existente encontrado: ${existingComprador.data.nombre}`, 'info');
                } else {
                    throw new Error('No encontrado');
                }
                
            } catch (searchError) {
                // NUEVO: Si no se encuentra, crear uno nuevo
                compradorData = await apiCall('/comprador', {
                    method: 'POST',
                    body: JSON.stringify({ nombre, telefono, correo, alias })
                });
                showToast('Nuevo comprador registrado', 'success');
            }
            
            // 2. Crear boleto (sin cambios)
            const boletoData = await apiCall('/boleto', {
                method: 'POST',
                body: JSON.stringify({
                    numero: numero.padStart(4, '0'),
                    comprador_id: compradorData.data.id,
                    precio: 500,
                    notas
                })
            });
            
            // Mostrar mensaje de éxito con información importante
            showToast(boletoData.message, 'success');
            
            // Limpiar formulario
            form.reset();
            document.getElementById('numero-status').innerHTML = '';
            
            // Actualizar datos
            await loadEstadisticas();
            
        } catch (error) {
            showToast(error.message || 'Error procesando venta', 'error');
        } finally {
            toggleLoading(false);
        }
    });
}