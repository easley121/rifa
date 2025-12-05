/**
 * main.js - JavaScript principal para páginas públicas
 * Maneja la funcionalidad de la página de inicio y consulta de boletos
 */

// ================================
// VARIABLES GLOBALES
// ================================

let estadisticasCache = null;
let ultimaActualizacion = null;

// ================================
// UTILIDADES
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
        credentials: 'include' // Para incluir cookies de sesión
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

/**
 * Obtener estadísticas públicas
 */
async function getEstadisticas() {
    try {
        const data = await apiCall('/estadisticas');
        estadisticasCache = data.data;
        ultimaActualizacion = new Date();
        return data.data;
    } catch (error) {
        showToast('Error al cargar estadísticas', 'error');
        throw error;
    }
}

/**
 * MODIFICAR FUNCIÓN: consultarBoletos
 * Reemplazar la función completa (línea ~135 aproximadamente)
 */
async function consultarBoletos(telefono) {
    try {
        // CAMBIO: Enviar teléfono en lugar de compradorId
        const data = await apiCall('/consulta', {
            method: 'POST',
            body: JSON.stringify({ telefono: telefono }) // CAMBIO aquí
        });
        return data.data;
    } catch (error) {
        if (error.message.includes('no se encontró') || error.message.includes('no encontrado')) {
            return null;
        }
        showToast('Error al consultar boletos', 'error');
        throw error;
    }
}


/**
 * Obtener información del ganador
 */
async function getGanador() {
    try {
        const data = await apiCall('/ganador');
        return data.data;
    } catch (error) {
        console.error('Error obteniendo ganador:', error);
        return null;
    }
}

// ================================
// FUNCIONES DE LA PÁGINA PRINCIPAL
// ================================

/**
 * Actualizar estadísticas en la página principal
 */
async function actualizarEstadisticas() {
    try {
        const stats = await getEstadisticas();
        
        // Actualizar números
        const boletosVendidosEl = document.getElementById('boletos-vendidos');
        const metaBoletosEl = document.getElementById('meta-boletos');
        const progressFillEl = document.getElementById('progress-fill');
        const progressPercentageEl = document.getElementById('progress-percentage');
        const fechaSorteoEl = document.getElementById('fecha-sorteo');
        const descripcionEl = document.getElementById('sorteo-descripcion');
        
        if (boletosVendidosEl) {
            animateNumber(boletosVendidosEl, parseInt(boletosVendidosEl.textContent) || 0, stats.boletos_vendidos);
        }
        
        if (metaBoletosEl) {
            metaBoletosEl.textContent = stats.meta_boletos;
        }
        
        if (fechaSorteoEl) {
            fechaSorteoEl.textContent = formatDate(stats.fecha_sorteo);
        }
        
        if (descripcionEl && stats.descripcion_sorteo) {
            descripcionEl.textContent = stats.descripcion_sorteo;
        }
        
        // Actualizar barra de progreso
        if (progressFillEl && progressPercentageEl) {
            const porcentaje = Math.min(stats.porcentaje_vendido, 100);
            progressFillEl.style.width = `${porcentaje}%`;
            progressPercentageEl.textContent = `${porcentaje}%`;
        }
        
        // Verificar si hay ganador
        await verificarGanador();
        
    } catch (error) {
        console.error('Error actualizando estadísticas:', error);
    }
}

/**
 * Animar número con efecto de contador
 */
function animateNumber(element, from, to, duration = 1000) {
    const startTime = performance.now();
    const difference = to - from;
    
    function updateNumber(currentTime) {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);
        
        const current = Math.round(from + (difference * progress));
        element.textContent = current;
        
        if (progress < 1) {
            requestAnimationFrame(updateNumber);
        }
    }
    
    requestAnimationFrame(updateNumber);
}

/**
 * Verificar y mostrar ganador si existe
 */
async function verificarGanador() {
    try {
        const ganador = await getGanador();
        const winnerSection = document.getElementById('winner-section');
        
        if (ganador && winnerSection) {
            // Actualizar información del ganador
            const numeroGanadorEl = document.getElementById('numero-ganador');
            const nombreGanadorEl = document.getElementById('nombre-ganador');
            const fechaGanadorEl = document.getElementById('fecha-ganador');
            
            if (numeroGanadorEl) numeroGanadorEl.textContent = ganador.numero_ganador;
            if (nombreGanadorEl) nombreGanadorEl.textContent = ganador.nombre_mostrar || 'Por confirmar';
            if (fechaGanadorEl) fechaGanadorEl.textContent = formatDate(ganador.fecha_sorteo);
            
            // Mostrar sección de ganador
            winnerSection.style.display = 'block';
            winnerSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    } catch (error) {
        console.error('Error verificando ganador:', error);
    }
}

// ================================
// FUNCIONES DE CONSULTA
// ================================

/**
 * MODIFICAR FUNCIÓN: handleConsultaForm
 * Reemplazar la función completa (línea ~170 aproximadamente)
 */
function handleConsultaForm() {
    const form = document.getElementById('consulta-form');
    if (!form) return;
    
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        // CAMBIO: Obtener teléfono en lugar de compradorId
        const telefono = document.getElementById('comprador-telefono').value.trim();
        if (!telefono) {
            showToast('Por favor ingresa tu número telefónico', 'warning');
            return;
        }
        
        // NUEVO: Validación de teléfono en el frontend
        const telefonoLimpio = telefono.replace(/\D/g, ''); // Remover caracteres no numéricos
        if (telefonoLimpio.length !== 10) {
            showToast('El número telefónico debe tener exactamente 10 dígitos', 'warning');
            return;
        }
        
        toggleLoading(true);
        
        try {
            // CAMBIO: Pasar teléfono limpio a la función
            const resultado = await consultarBoletos(telefonoLimpio);
            
            if (resultado) {
                mostrarResultadosConsulta(resultado);
            } else {
                mostrarNoResults();
            }
        } catch (error) {
            showToast('Error al consultar boletos', 'error');
            mostrarNoResults();
        } finally {
            toggleLoading(false);
        }
    });
}


/**
 * Mostrar resultados de la consulta
 */
function mostrarResultadosConsulta(data) {
    // Ocultar otras secciones
    document.getElementById('no-results').style.display = 'none';
    
    // Mostrar sección de resultados
    const resultsSection = document.getElementById('results-section');
    resultsSection.style.display = 'block';
    
    // Actualizar información del comprador
    document.getElementById('comprador-nombre').textContent = data.comprador.nombre;
    document.getElementById('comprador-telefono').textContent = data.comprador.telefono;
    
    const aliasRow = document.getElementById('alias-row');
    if (data.comprador.alias) {
        document.getElementById('comprador-alias').textContent = data.comprador.alias;
        aliasRow.style.display = 'flex';
    } else {
        aliasRow.style.display = 'none';
    }
    
    // Actualizar resumen
    document.getElementById('total-boletos').textContent = data.total_boletos;
    document.getElementById('total-pagado').textContent = formatCurrency(data.total_pagado);
    
    // Mostrar boletos
    mostrarBoletos(data.boletos);
    
    // Verificar estado del sorteo
    verificarEstadoSorteo(data.boletos);
    
    // Scroll a resultados
    resultsSection.scrollIntoView({ behavior: 'smooth' });
}

/**
 * Mostrar lista de boletos
 */
function mostrarBoletos(boletos) {
    const grid = document.getElementById('boletos-grid');
    if (!grid) return;
    
    grid.innerHTML = '';
    
    boletos.forEach(boleto => {
        const boletoCard = document.createElement('div');
        boletoCard.className = 'boleto-card';
        
        boletoCard.innerHTML = `
            <div class="boleto-header">
                <div class="boleto-numero">${boleto.numero}</div>
                <div class="boleto-precio">${formatCurrency(boleto.precio)}</div>
            </div>
            <div class="boleto-footer">
                <div class="boleto-fecha">Comprado: ${formatDateTime(boleto.fecha_venta)}</div>
            </div>
        `;
        
        grid.appendChild(boletoCard);
    });
}

/**
 * Verificar estado del sorteo para los boletos consultados
 */
async function verificarEstadoSorteo(boletos) {
    try {
        const ganador = await getGanador();
        const winnerStatus = document.getElementById('winner-status');
        
        if (ganador && winnerStatus) {
            // Verificar si alguno de los boletos del usuario ganó
            const numeroGanador = ganador.numero_ganador;
            const boletosUsuario = boletos.map(b => b.numero);
            const usuarioGano = boletosUsuario.includes(numeroGanador);
            
            if (usuarioGano) {
                winnerStatus.innerHTML = `
                    <div class="status-winner">
                        <div class="status-icon">🎉</div>
                        <div class="status-text">
                            <h4>¡FELICIDADES! ¡HAS GANADO!</h4>
                            <p>Tu boleto número <strong>${numeroGanador}</strong> resultó ganador.</p>
                            <p>Fecha del sorteo: ${formatDate(ganador.fecha_sorteo)}</p>
                        </div>
                    </div>
                `;
            } else {
                winnerStatus.innerHTML = `
                    <div class="status-finished">
                        <div class="status-icon">🏆</div>
                        <div class="status-text">
                            <h4>Sorteo Finalizado</h4>
                            <p>El número ganador fue: <strong>${numeroGanador}</strong></p>
                            <p>Lamentablemente, ninguno de tus boletos resultó ganador.</p>
                            <p>¡Gracias por tu participación y apoyo!</p>
                        </div>
                    </div>
                `;
            }
        }
    } catch (error) {
        console.error('Error verificando estado del sorteo:', error);
    }
}

/**
 * Mostrar mensaje de no resultados
 */
function mostrarNoResults() {
    document.getElementById('results-section').style.display = 'none';
    document.getElementById('no-results').style.display = 'block';
    
    // Scroll a no results
    document.getElementById('no-results').scrollIntoView({ behavior: 'smooth' });
}

/**
 * Manejar botón "Intentar de nuevo"
 */
function handleTryAgain() {
    const tryAgainBtn = document.getElementById('try-again');
    if (tryAgainBtn) {
        tryAgainBtn.addEventListener('click', () => {
            document.getElementById('no-results').style.display = 'none';
            document.getElementById('comprador-id').value = '';
            document.getElementById('comprador-id').focus();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    }
}

/**
 * MODIFICAR FUNCIÓN: handleRefreshConsulta
 * Actualizar para usar teléfono (línea ~280 aproximadamente)
 */
function handleRefreshConsulta() {
    const refreshBtn = document.getElementById('refresh-consulta');
    if (refreshBtn) {
        refreshBtn.addEventListener('click', () => {
            // CAMBIO: Obtener teléfono en lugar de compradorId
            const telefono = document.getElementById('comprador-telefono').value.trim();
            if (telefono) {
                document.getElementById('consulta-form').dispatchEvent(new Event('submit'));
            }
        });
    }
}

// ================================
// EVENTOS GENERALES
// ================================

/**
 * Manejar botón de actualizar estadísticas
 */
function handleRefreshStats() {
    const refreshBtn = document.getElementById('refresh-stats');
    if (refreshBtn) {
        refreshBtn.addEventListener('click', async () => {
            refreshBtn.textContent = 'Actualizando...';
            refreshBtn.disabled = true;
            
            try {
                await actualizarEstadisticas();
                showToast('Estadísticas actualizadas', 'success');
            } catch (error) {
                showToast('Error al actualizar estadísticas', 'error');
            } finally {
                refreshBtn.textContent = 'Actualizar Estadísticas';
                refreshBtn.disabled = false;
            }
        });
    }
}

// ================================
// INICIALIZACIÓN
// ================================

/**
 * Inicializar la aplicación cuando el DOM esté listo
 */
document.addEventListener('DOMContentLoaded', () => {
    console.log('🚀 Inicializando aplicación...');
    
    // Determinar qué página estamos cargando
    const isHomePage = document.getElementById('boletos-vendidos') !== null;
    const isConsultaPage = document.getElementById('consulta-form') !== null;
    
    // Inicializar funcionalidad común
    handleRefreshStats();
    
    if (isHomePage) {
        console.log('📊 Cargando página principal...');
        // Cargar estadísticas iniciales
        actualizarEstadisticas();
        
        // Actualizar estadísticas cada 30 segundos
        setInterval(actualizarEstadisticas, 30000);
    }
    
    if (isConsultaPage) {
        console.log('🔍 Cargando página de consulta...');
        handleConsultaForm();
        handleTryAgain();
        handleRefreshConsulta();
    }
    
    // Ocultar loading inicial
    setTimeout(() => {
        toggleLoading(false);
    }, 500);
    
    console.log('✅ Aplicación inicializada correctamente');
});

// ================================
// MANEJO DE ERRORES GLOBALES
// ================================

window.addEventListener('error', (event) => {
    console.error('Error global capturado:', event.error);
    showToast('Ocurrió un error inesperado', 'error');
});

window.addEventListener('unhandledrejection', (event) => {
    console.error('Promesa rechazada no manejada:', event.reason);
    showToast('Error de conexión', 'error');
    event.preventDefault();
});

// Exportar funciones útiles para debugging en desarrollo
if (typeof window !== 'undefined') {
    window.rifasDebug = {
        getEstadisticas,
        consultarBoletos,
        showToast,
        toggleLoading
    };
}