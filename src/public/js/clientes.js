// ══════════════════════════════════════════════════════════════════════════════
//  MÓDULO: CLIENTES  — versión mejorada
//  Cambios:
//    • Botón "Ver" → modal historial completo (matrículas, asistencias, caja)
//    • Botón único adaptativo: "Matricular" / "Renovar" / "Congelada"
//    • Al presionar "Renovar" abre modal de acción con opciones en la parte
//      superior: Congelar/Descongelar y Eliminar membresía (+ siempre pide motivo)
//    • Filtro de fechas en historial
// ══════════════════════════════════════════════════════════════════════════════

let _filtroClienteActual = 'todos';

// ── CARGAR CLIENTES ───────────────────────────────────────────────────────────
async function loadClientes() {
  document.getElementById('tbodyClientes').innerHTML =
    '<tr class="loading-row"><td colspan="11">Cargando...</td></tr>';
  try {
    dataClientes = await api('GET', '/api/clientes');
    const stats  = await api('GET', '/api/clientes/stats');

    document.getElementById('cl-activos').textContent   = stats.activos;
    document.getElementById('cl-vencidas').textContent    = stats.vencidas;
    document.getElementById('cl-congeladas').textContent  = stats.congeladas;
    document.getElementById('cl-mes').textContent       = stats.este_mes;

    const el = document.getElementById('countClientes');
    if (el) el.textContent = dataClientes.length;

    filtroCliente(
      _filtroClienteActual,
      document.querySelector(`.chip[data-f="${_filtroClienteActual}"]`)
    );
  } catch (e) {
    document.getElementById('tbodyClientes').innerHTML =
      `<tr class="empty-row"><td colspan="11">${e.message}</td></tr>`;
  }
}

// ── FILTROS ───────────────────────────────────────────────────────────────────
function filtroCliente(f, el) {
  _filtroClienteActual = f;
  document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
  if (el) el.classList.add('active');

  let data = dataClientes;
  if (f === 'activos')   data = data.filter(c => c.activo);
  if (f === 'vencidas')   data = data.filter(c => c.memb_estado === 'vencida');
  if (f === 'congeladas') data = data.filter(c => c.memb_estado === 'congelada');
  if (f === 'saldo')     data = data.filter(c => c.memb_saldo > 0);

  clientesFiltrados = data;
  renderClientes(data);
}

// ── RENDER TABLA ──────────────────────────────────────────────────────────────
function renderClientes(data) {
  const tbody = document.getElementById('tbodyClientes');
  if (!data.length) {
    tbody.innerHTML = '<tr class="empty-row"><td colspan="11">Sin clientes</td></tr>';
    return;
  }

  tbody.innerHTML = data.map(c => {
    // Calcular estadoEfectivo PRIMERO antes de usarlo
    const hoy = new Date(); hoy.setHours(0,0,0,0);
    const fechaFin = c.memb_fecha_fin ? new Date(c.memb_fecha_fin.split('T')[0] + 'T12:00:00') : null;
    const yaVencioFecha = fechaFin && fechaFin < hoy;
    const estadoEfectivo = (c.memb_estado === 'activa' && yaVencioFecha) ? 'vencida' : c.memb_estado;

    let planTag = '<span style="color:#bbb;font-size:12px">—</span>';
    if (c.plan_nombre && estadoEfectivo !== 'anulada') {
        planTag = `<span class="tag-plan">${c.plan_nombre}</span>`;
    }

    const vence = (c.memb_fecha_fin && estadoEfectivo !== 'anulada') ? formatFechaCorta(c.memb_fecha_fin) : '—';

    // Badge de estado membresía
    let estadoBadge = '<span style="color:#bbb;font-size:12px">Sin memb.</span>';
    if (estadoEfectivo) {
      if (c.memb_saldo > 0 && estadoEfectivo !== 'anulada') {
        estadoBadge = '<span class="tag-estado-pendiente">Saldo pend.</span>';
      } else if (estadoEfectivo === 'activa') {
        estadoBadge = '<span class="tag-estado-activa">Activa</span>';
      } else if (estadoEfectivo === 'vencida') {
        estadoBadge = '<span class="tag-estado-vencida">Vencida</span>';
      } else if (estadoEfectivo === 'congelada') {
        estadoBadge = `<span class="tag-estado-activa" style="background:#e3f2fd;color:#1565c0">Congelada</span>`;
      } else {
        estadoBadge = `<span class="tag-estado-anulada">${estadoEfectivo.charAt(0).toUpperCase() + estadoEfectivo.slice(1)}</span>`;
      }
    }

    const tipoTag = (c.memb_tipo && estadoEfectivo !== 'anulada')
      ? `<span class="badge-estado ${c.memb_tipo === 'nuevo' ? 'tag-tipo-nuevo' :
          c.memb_tipo === 'renovacion' ? 'tag-tipo-renov' : 'tag-tipo-inter'}">
          ${c.memb_tipo === 'nuevo' ? 'Nuevo' : c.memb_tipo === 'renovacion' ? 'Renov.' : 'Interdiario'}
         </span>`
      : '<span style="color:#bbb;font-size:12px">—</span>';

    const asesor = (c.asesor && estadoEfectivo !== 'anulada') ? c.asesor : '—';

    // ── BOTÓN ÚNICO ADAPTATIVO ──────────────────────────────────────────────
    // Activa o Vencida              → "Renovar"    (naranja, abre modal de acción)
    // Congelada                     → "Congelada"  (azul, abre modal de acción)
    // Anulada pero ya tuvo membresía→ "Renovar"    (naranja, abre modal sin acciones rápidas)
    // Sin ninguna membresía previa  → "Matricular" (verde)

    const _nom = (c.nombre + ' ' + c.apellido).replace(/'/g, "\\'");
    const tienePrevias = parseInt(c.total_membresias || 0) > 0;
    let btnMemb = '';

    if (estadoEfectivo === 'activa' || estadoEfectivo === 'vencida') {
      btnMemb = `
        <button class="btn-cl-renovar"
          onclick="abrirModalAccionMemb(${c.id_cliente}, ${c.id_membresia || 'null'}, '${_nom}', '${estadoEfectivo}')">
          <i class="bi bi-arrow-repeat"></i> Renovar
        </button>`;
    } else if (estadoEfectivo === 'congelada') {
      btnMemb = `
        <button class="btn-cl-congelada"
          onclick="abrirModalAccionMemb(${c.id_cliente}, ${c.id_membresia || 'null'}, '${_nom}', '${estadoEfectivo}')">
          <i class="bi bi-snow"></i> Congelada
        </button>`;
    } else if (estadoEfectivo === 'anulada' && tienePrevias) {
      // Última membresía anulada → el cliente ya fue matriculado, mostrar Renovar
      // Abrimos el modal de membresía en modo renovación (sin barra de acciones rápidas)
      btnMemb = `
        <button class="btn-cl-renovar"
          onclick="matricularCliente(${c.id_cliente})">
          <i class="bi bi-arrow-repeat"></i> Renovar
        </button>`;
    } else {
      // Sin ninguna membresía previa → primera vez
      btnMemb = `
        <button class="btn-cl-matricular"
          onclick="matricularCliente(${c.id_cliente})">
          <i class="bi bi-person-plus"></i> Matricular
        </button>`;
    }

    return `<tr>
      <td>
        <button class="btn-cl-ver" title="Ver historial del cliente"
          onclick="verHistorialCliente(${c.id_cliente})">
          <i class="bi bi-eye"></i> Ver
        </button>
      </td>
      <td><strong>${c.nombre} ${c.apellido}</strong></td>
      <td><code>${c.dni}</code></td>
      <td>${c.celular || c.telefono || '—'}</td>
      <td style="font-size:12px;color:#666">${formatFechaCorta(c.fecha_registro)}</td>
      <td>${planTag}</td>
      <td style="font-size:12px">${vence}</td>
      <td>${estadoBadge}</td>
      <td>${tipoTag}</td>
      <td><span class="asesor-tag">${asesor}</span></td>
      <td style="display:flex;gap:5px;align-items:center">
        ${btnMemb}
        <button class="btn-icon" title="Editar cliente" onclick="editCliente(${c.id_cliente})">
          <i class="bi bi-pencil"></i>
        </button>
        <button class="btn-icon danger" title="Eliminar cliente"
          onclick="confirmarEliminarCliente(${c.id_cliente},'${(c.nombre+' '+c.apellido).replace(/'/g,"\\'")}')">
          <i class="bi bi-trash"></i>
        </button>
      </td>
    </tr>`;
  }).join('');
}

// ── INYECTAR CSS BOTONES ──────────────────────────────────────────────────────
(function injectBotonesCSS() {
  if (document.getElementById('cl-botones-style')) return;
  const style = document.createElement('style');
  style.id = 'cl-botones-style';
  style.textContent = `
    .btn-cl-ver {
      display:inline-flex;align-items:center;gap:4px;
      padding:5px 11px;font-size:12px;font-weight:600;
      background:#e8f0fe;color:#1a73e8;border:1px solid #c5d8fc;
      border-radius:7px;cursor:pointer;white-space:nowrap;
      transition:background .15s;
    }
    .btn-cl-ver:hover { background:#d2e3fc; }

    /* Ancho fijo compartido para que todos los botones adaptativos
       (Renovar / Matricular / Congelada) queden alineados en la columna */
    .btn-cl-renovar,
    .btn-cl-matricular,
    .btn-cl-congelada {
      display:inline-flex;align-items:center;justify-content:center;gap:4px;
      width:100px;padding:5px 0;font-size:12px;font-weight:600;
      border-radius:7px;cursor:pointer;white-space:nowrap;
      transition:background .15s;border-width:1px;border-style:solid;
    }
    .btn-cl-renovar    { background:#fff8e1;color:#f57f17;border-color:#ffe082; }
    .btn-cl-renovar:hover { background:#fff3cd; }
    .btn-cl-matricular { background:#e8f5e9;color:#2e7d32;border-color:#a5d6a7; }
    .btn-cl-matricular:hover { background:#c8e6c9; }
    .btn-cl-congelada  { background:#e3f2fd;color:#1565c0;border-color:#90caf9; }
    .btn-cl-congelada:hover { background:#bbdefb; }

    /* ── Modal Membresía — header acciones rápidas (Renovar/Congelada) ── */
    #membAccionesRapidas .memb-btn-freeze:hover { filter: brightness(0.93); }
    #membAccionesRapidas .memb-btn-delete:hover { filter: brightness(0.93); }
  `;
  document.head.appendChild(style);
})();

// ══════════════════════════════════════════════════════════════════════════════
//  MODAL DE ACCIÓN MEMBRESÍA  (1 solo click — abre directo el modal de membresía
//  con el header de acciones integrado en la parte superior)
// ══════════════════════════════════════════════════════════════════════════════

function abrirModalAccionMemb(idCliente, idMembresia, nombre, estadoEfectivo) {
  const esCongelada = estadoEfectivo === 'congelada';

  // Preparar el formulario de membresía en modo Renovar
  resetMembresiaForm();
  cargarPlanesSelect();
  cargarAsesoresSelect();

  setTimeout(() => {
    const c = dataClientes.find(x => String(x.id_cliente) === String(idCliente));
    if (c) seleccionarClienteMemb(c.id_cliente, `${c.nombre} ${c.apellido}`, c.dni);
  }, 100);

  // ── Hero header ──
  const tituloTexto = esCongelada ? '❄️ Membresía Congelada' : '🔄 Renovar Membresía';
  document.getElementById('modalMembresiaTitle').textContent = tituloTexto;
  document.getElementById('membHeroSub').textContent = nombre;

  // Icono hero según estado
  const heroIcon = document.getElementById('membHeroIcon');
  heroIcon.innerHTML = esCongelada
    ? '<i class="bi bi-snow"></i>'
    : '<i class="bi bi-arrow-repeat"></i>';
  heroIcon.style.background = esCongelada
    ? 'linear-gradient(135deg,#1565c0,#1976d2)'
    : 'linear-gradient(135deg,#ff6f00,#ffa000)';

  // ── Mostrar barra de acciones rápidas ──
  const headerAcciones = document.getElementById('membAccionesRapidas');
  headerAcciones.classList.add('visible');

  // Configurar botón Congelar/Descongelar
  const btnFreeze      = document.getElementById('membBtnFreeze');
  const btnFreezeIcon  = document.getElementById('membBtnFreezeIcon');
  const btnFreezeTexto = document.getElementById('membBtnFreezeTexto');

  if (esCongelada) {
    btnFreezeTexto.textContent   = 'Descongelar membresía';
    btnFreeze.style.background   = 'linear-gradient(135deg,#e8f5e9,#c8e6c9)';
    btnFreeze.style.color        = '#2e7d32';
    btnFreeze.style.boxShadow    = '0 2px 8px rgba(46,125,50,.15)';
    btnFreezeIcon.className      = 'bi bi-play-circle';
  } else {
    btnFreezeTexto.textContent   = 'Congelar membresía';
    btnFreeze.style.background   = 'linear-gradient(135deg,#e3f2fd,#bbdefb)';
    btnFreeze.style.color        = '#1565c0';
    btnFreeze.style.boxShadow    = '0 2px 8px rgba(21,101,192,.15)';
    btnFreezeIcon.className      = 'bi bi-snow';
  }

  btnFreeze.onclick = () => {
    closeModal('modalMembresia');
    congelarClienteMemb(idMembresia, esCongelada ? 'descongelar' : 'congelar', nombre);
  };

  document.getElementById('membBtnDelete').onclick = () => {
    closeModal('modalMembresia');
    anularMembresiaCliente(idMembresia, nombre);
  };

  // ── Aviso y bloqueo si está congelada ──
  const formContent   = document.getElementById('membFormContent');
  const frozenNotice  = document.getElementById('membFrozenNotice');
  if (esCongelada) {
    formContent.classList.add('frozen');
    if (frozenNotice) frozenNotice.classList.add('visible');
  } else {
    formContent.classList.remove('frozen');
    if (frozenNotice) frozenNotice.classList.remove('visible');
  }

  document.getElementById('modalMembresia').classList.add('open');
}

// ── CONGELAR / DESCONGELAR MEMBRESÍA DESDE CLIENTES ──────────────────────────
function congelarClienteMemb(idMembresia, accion, nombre) {
  if (!document.getElementById('modalCongelarCl')) {
    document.body.insertAdjacentHTML('beforeend', `
    <div class="modal-overlay" id="modalCongelarCl" style="z-index:1060">
      <div class="modal-box" style="width:420px">
        <div class="modal-title" id="titCongelarCl"></div>
        <div class="alert-msg" id="alertCongelarCl"></div>
        <p id="textoCongelarCl" style="color:#555;margin-bottom:14px;font-size:14px"></p>
        <div class="mb-3">
          <div class="form-label">Motivo <span style="color:#c62828">*</span></div>
          <textarea class="form-control" id="motivoCongelarCl" rows="3"
            placeholder="Ingresa el motivo obligatoriamente..."></textarea>
        </div>
        <div class="modal-footer">
          <button class="btn-cancel" onclick="closeModal('modalCongelarCl')">Cancelar</button>
          <button class="btn-save" id="btnConfCongelarCl">Confirmar</button>
        </div>
      </div>
    </div>`);
  }

  const esCongelar = accion === 'congelar';
  document.getElementById('titCongelarCl').textContent   = esCongelar ? '❄️ Congelar membresía' : '▶️ Descongelar membresía';
  document.getElementById('textoCongelarCl').textContent = esCongelar
    ? `Se pausará la membresía de ${nombre}. El tiempo congelado no descontará días del plan.`
    : `Se reactivará la membresía de ${nombre} y continuará el conteo de días.`;
  document.getElementById('motivoCongelarCl').value = '';
  document.getElementById('alertCongelarCl').className = 'alert-msg';

  const btn = document.getElementById('btnConfCongelarCl');
  btn.innerHTML = esCongelar ? '<i class="bi bi-snow me-1"></i>Congelar' : '<i class="bi bi-play-circle me-1"></i>Descongelar';
  btn.style.background = esCongelar ? '#1565c0' : '#2e7d32';

  btn.onclick = async () => {
    const motivo = document.getElementById('motivoCongelarCl').value.trim();
    if (!motivo) { showAlert('alertCongelarCl', 'El motivo es obligatorio'); return; }
    try {
      await api('PUT', `/api/membresias/${idMembresia}`, {
        estado: esCongelar ? 'congelada' : 'activa',
        observaciones: motivo
      });
      closeModal('modalCongelarCl');
      loadClientes();
      loadMembresias?.();
    } catch (e) { showAlert('alertCongelarCl', e.message); }
  };

  document.getElementById('modalCongelarCl').classList.add('open');
}

// ── ANULAR MEMBRESÍA DESDE CLIENTES ─────────────────────────────────────────
function anularMembresiaCliente(idMembresia, nombre) {
  if (!document.getElementById('modalElimMembCl')) {
    document.body.insertAdjacentHTML('beforeend', `
    <div class="modal-overlay" id="modalElimMembCl" style="z-index:1060">
      <div class="modal-box" style="width:430px">
        <div class="modal-title" style="color:#6a1b9a">🚫 Anular membresía</div>
        <div class="alert-msg" id="alertElimMembCl"></div>
        <p id="textoElimMembCl" style="color:#555;margin-bottom:6px;font-size:14px"></p>
        <p style="color:#6a1b9a;font-size:12px;margin-bottom:14px">
          ⚠️ La membresía quedará en estado <strong>Anulada</strong>. El historial se conserva.
        </p>
        <div class="mb-3">
          <div class="form-label">Motivo de anulación <span style="color:#c62828">*</span></div>
          <textarea class="form-control" id="motivoElimMembCl" rows="3"
            placeholder="Describe el motivo de la anulación..."></textarea>
        </div>
        <div class="modal-footer">
          <button class="btn-cancel" onclick="closeModal('modalElimMembCl')">Cancelar</button>
          <button id="btnConfElimMembCl"
            style="background:#6a1b9a;color:#fff;border:none;padding:8px 18px;border-radius:8px;font-weight:700;cursor:pointer">
            <i class="bi bi-slash-circle me-1"></i>Anular membresía
          </button>
        </div>
      </div>
    </div>`);
  }

  document.getElementById('textoElimMembCl').textContent = `¿Anular la membresía de ${nombre}?`;
  document.getElementById('motivoElimMembCl').value = '';
  document.getElementById('alertElimMembCl').className = 'alert-msg';

  document.getElementById('btnConfElimMembCl').onclick = async () => {
    const motivo = document.getElementById('motivoElimMembCl').value.trim();
    if (!motivo) { showAlert('alertElimMembCl', 'El motivo es obligatorio'); return; }
    try {
      await api('PUT', `/api/membresias/${idMembresia}`, {
        estado: 'anulada',
        observaciones: motivo
      });
      closeModal('modalElimMembCl');
      loadClientes();
      loadMembresias?.();
    } catch (e) { showAlert('alertElimMembCl', e.message); }
  };

  document.getElementById('modalElimMembCl').classList.add('open');
}

// ── ELIMINAR CLIENTE (soft-delete por cambio de estado) ──────────────────────
function confirmarEliminarCliente(idCliente, nombre) {
  if (!document.getElementById('modalElimCl')) {
    document.body.insertAdjacentHTML('beforeend', `
    <div class="modal-overlay" id="modalElimCl">
      <div class="modal-box" style="width:430px">
        <div class="modal-title" style="color:#c62828">🗑️ Eliminar cliente</div>
        <div class="alert-msg" id="alertElimCl"></div>
        <p id="textoElimCl" style="color:#555;margin-bottom:6px;font-size:14px"></p>
        <p style="color:#c62828;font-size:12px;margin-bottom:14px">
          ⚠️ El cliente pasará a estado <strong>Inactivo</strong>. El historial se conserva y puede reactivarse.
        </p>
        <div class="mb-3">
          <div class="form-label">Motivo de eliminación <span style="color:#c62828">*</span></div>
          <textarea class="form-control" id="motivoElimCl" rows="3"
            placeholder="Describe el motivo..."></textarea>
        </div>
        <div class="modal-footer">
          <button class="btn-cancel" onclick="closeModal('modalElimCl')">Cancelar</button>
          <button id="btnConfElimCl"
            style="background:#c62828;color:#fff;border:none;padding:8px 18px;border-radius:8px;font-weight:700;cursor:pointer">
            <i class="bi bi-trash me-1"></i>Eliminar cliente
          </button>
        </div>
      </div>
    </div>`);
  }

  document.getElementById('textoElimCl').textContent = `¿Eliminar al cliente ${nombre} del sistema?`;
  document.getElementById('motivoElimCl').value = '';
  document.getElementById('alertElimCl').className = 'alert-msg';

  document.getElementById('btnConfElimCl').onclick = async () => {
    const motivo = document.getElementById('motivoElimCl').value.trim();
    if (!motivo) { showAlert('alertElimCl', 'El motivo es obligatorio'); return; }
    try {
      await api('PATCH', `/api/clientes/${idCliente}/estado`, { activo: false, motivo });
      closeModal('modalElimCl');
      loadClientes();
    } catch (e) { showAlert('alertElimCl', e.message); }
  };

  document.getElementById('modalElimCl').classList.add('open');
}

// ── RESET FORMULARIO ──────────────────────────────────────────────────────────
function resetClienteForm() {
  ['clienteId','clienteNombre','clienteApellido','clienteDni',
   'clienteCelular','clienteFechaNac','clienteFotoPerfil',
   'ce1Nombre','ce1Parentesco','ce1Telefono',
   'ce2Nombre','ce2Parentesco','ce2Telefono'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  document.getElementById('clienteDni').readOnly    = false;
  document.getElementById('clienteMayorEdad').value = 'si';
  document.getElementById('alertCliente').className = 'alert-msg';

  // Hero: modo nuevo cliente
  document.getElementById('modalClienteTitle').textContent = 'Registrar nuevo cliente';
  const heroSub = document.getElementById('clHeroSub');
  if (heroSub) heroSub.textContent = 'Completa los datos personales del cliente';
  const heroAv = document.getElementById('clHeroAvatar');
  if (heroAv) {
    heroAv.style.background = 'linear-gradient(135deg,#1976d2,#42a5f5)';
    heroAv.innerHTML = '<i class="bi bi-person-plus-fill"></i>';
  }

  // Reset avatar preview
  const prev = document.getElementById('clAvatarPreview');
  if (prev) prev.innerHTML = '<i class="bi bi-person-fill" style="font-size:26px"></i>';

  // Botón guardar
  const btnText = document.getElementById('clBtnSaveText');
  if (btnText) btnText.textContent = 'Registrar cliente';
}

// ── EDITAR ────────────────────────────────────────────────────────────────────
function editCliente(id) {
  const c = dataClientes.find(x => String(x.id_cliente) === String(id));
  if (!c) return;

  resetClienteForm();

  document.getElementById('clienteId').value       = id;
  document.getElementById('clienteNombre').value   = c.nombre;
  document.getElementById('clienteApellido').value = c.apellido;
  document.getElementById('clienteDni').value      = c.dni;
  document.getElementById('clienteDni').readOnly   = true;
  document.getElementById('clienteCelular').value  = c.celular || '';
  document.getElementById('clienteFechaNac').value = c.fecha_nacimiento
    ? c.fecha_nacimiento.split('T')[0] : '';
  document.getElementById('clienteFotoPerfil').value = c.foto_perfil || '';

  // Preview de foto si existe
  previewClienteAvatar(c.foto_perfil || '');

  const ces = Array.isArray(c.contactos_emergencia) ? c.contactos_emergencia : [];
  if (ces[0]) {
    document.getElementById('ce1Nombre').value      = ces[0].nombre      || '';
    document.getElementById('ce1Parentesco').value  = ces[0].parentesco  || '';
    document.getElementById('ce1Telefono').value    = ces[0].telefono    || '';
  }
  if (ces[1]) {
    document.getElementById('ce2Nombre').value      = ces[1].nombre      || '';
    document.getElementById('ce2Parentesco').value  = ces[1].parentesco  || '';
    document.getElementById('ce2Telefono').value    = ces[1].telefono    || '';
  }

  // Hero: modo editar
  document.getElementById('modalClienteTitle').textContent = 'Editar cliente';
  const heroSub = document.getElementById('clHeroSub');
  if (heroSub) heroSub.textContent = `${c.nombre} ${c.apellido} · DNI ${c.dni}`;
  const heroAv = document.getElementById('clHeroAvatar');
  if (heroAv) {
    heroAv.style.background = 'linear-gradient(135deg,#ff8f00,#ffa000)';
    heroAv.innerHTML = '<i class="bi bi-pencil-fill"></i>';
  }

  document.getElementById('alertCliente').className = 'alert-msg';
  const btnText = document.getElementById('clBtnSaveText');
  if (btnText) btnText.textContent = 'Guardar cambios';

  document.getElementById('modalCliente').classList.add('open');
}

// ── PREVIEW FOTO PERFIL ───────────────────────────────────────────────────────
function previewClienteAvatar(url) {
  const prev = document.getElementById('clAvatarPreview');
  if (!prev) return;
  if (url && url.trim()) {
    prev.innerHTML = `<img src="${url.trim()}" alt="foto"
      onerror="this.parentElement.innerHTML='<i class=\\'bi bi-person-fill\\' style=\\'font-size:26px\\'></i>'">`;
  } else {
    prev.innerHTML = '<i class="bi bi-person-fill" style="font-size:26px"></i>';
  }
}

// ── GUARDAR ───────────────────────────────────────────────────────────────────
async function saveCliente() {
  const id         = document.getElementById('clienteId').value;
  const dni        = document.getElementById('clienteDni').value.trim();
  const nombre     = document.getElementById('clienteNombre').value.trim();
  const apellido   = document.getElementById('clienteApellido').value.trim();
  const celular    = document.getElementById('clienteCelular').value.trim();
  const fnac       = document.getElementById('clienteFechaNac').value;
  const fotoPerfil = document.getElementById('clienteFotoPerfil').value.trim();

  const ce1Tel  = document.getElementById('ce1Telefono').value.trim();
  const ce1Nom  = document.getElementById('ce1Nombre').value.trim();
  const ce1Par  = document.getElementById('ce1Parentesco').value.trim();
  const ce2Tel  = document.getElementById('ce2Telefono').value.trim();
  const ce2Nom  = document.getElementById('ce2Nombre').value.trim();
  const ce2Par  = document.getElementById('ce2Parentesco').value.trim();

  if (!nombre || !apellido || (!id && !dni)) {
    showAlert('alertCliente', 'Nombre, apellido y DNI son requeridos');
    return;
  }

  if (ce1Tel && !ce1Par) { showAlert('alertCliente', 'Contacto 1: el parentesco es obligatorio'); return; }
  if (ce1Tel && !ce1Nom) { showAlert('alertCliente', 'Contacto 1: el nombre es obligatorio'); return; }
  if (ce2Tel && !ce2Par) { showAlert('alertCliente', 'Contacto 2: el parentesco es obligatorio'); return; }
  if (ce2Tel && !ce2Nom) { showAlert('alertCliente', 'Contacto 2: el nombre es obligatorio'); return; }

  const contactos_emergencia = [];
  if (ce1Tel) contactos_emergencia.push({ nombre: ce1Nom, parentesco: ce1Par, telefono: ce1Tel });
  if (ce2Tel) contactos_emergencia.push({ nombre: ce2Nom, parentesco: ce2Par, telefono: ce2Tel });

  const body = {
    nombre, apellido,
    celular:             celular    || null,
    fecha_nacimiento:    fnac       || null,
    foto_perfil:         fotoPerfil || null,
    contactos_emergencia
  };

  try {
    if (id) {
      await api('PUT', `/api/clientes/${id}`, body);
    } else {
      await api('POST', '/api/clientes', { ...body, dni });
    }
    closeModal('modalCliente');
    loadClientes();
  } catch (e) { showAlert('alertCliente', e.message); }
}

// ══════════════════════════════════════════════════════════════════════════════
//  RENOVAR / MATRICULAR — abre modal membresía pre-seleccionando el cliente
// ══════════════════════════════════════════════════════════════════════════════

function matricularCliente(idCliente) {
  const c = dataClientes.find(x => String(x.id_cliente) === String(idCliente));
  if (!c) return;

  resetMembresiaForm();
  cargarPlanesSelect();
  cargarAsesoresSelect();

  setTimeout(() => {
    seleccionarClienteMemb(c.id_cliente, `${c.nombre} ${c.apellido}`, c.dni);
  }, 100);

  // Hero: modo matrícula
  document.getElementById('modalMembresiaTitle').textContent = `Nueva Matrícula`;
  document.getElementById('membHeroSub').textContent = `${c.nombre} ${c.apellido}`;
  const heroIcon = document.getElementById('membHeroIcon');
  heroIcon.innerHTML = '<i class="bi bi-person-plus-fill"></i>';
  heroIcon.style.background = 'linear-gradient(135deg,#2e7d32,#43a047)';

  // Ocultar acciones rápidas y aviso congelada
  document.getElementById('membAccionesRapidas').classList.remove('visible');
  const formContent  = document.getElementById('membFormContent');
  const frozenNotice = document.getElementById('membFrozenNotice');
  formContent.classList.remove('frozen');
  if (frozenNotice) frozenNotice.classList.remove('visible');

  document.getElementById('modalMembresia').classList.add('open');
}

function renovarCliente(idCliente) {
  const c = dataClientes.find(x => String(x.id_cliente) === String(idCliente));
  if (!c) return;

  resetMembresiaForm();
  cargarPlanesSelect();
  cargarAsesoresSelect();

  setTimeout(() => {
    seleccionarClienteMemb(c.id_cliente, `${c.nombre} ${c.apellido}`, c.dni);
  }, 100);

  // Hero: modo renovar directo (sin acciones rápidas)
  document.getElementById('modalMembresiaTitle').textContent = `Renovar Plan`;
  document.getElementById('membHeroSub').textContent = `${c.nombre} ${c.apellido}`;
  const heroIcon = document.getElementById('membHeroIcon');
  heroIcon.innerHTML = '<i class="bi bi-arrow-repeat"></i>';
  heroIcon.style.background = 'linear-gradient(135deg,#ff6f00,#ffa000)';

  // Ocultar acciones rápidas y aviso congelada
  document.getElementById('membAccionesRapidas').classList.remove('visible');
  const formContent  = document.getElementById('membFormContent');
  const frozenNotice = document.getElementById('membFrozenNotice');
  formContent.classList.remove('frozen');
  if (frozenNotice) frozenNotice.classList.remove('visible');

  document.getElementById('modalMembresia').classList.add('open');
}

// ══════════════════════════════════════════════════════════════════════════════
//  MODAL HISTORIAL DEL CLIENTE  (botón "Ver")
// ══════════════════════════════════════════════════════════════════════════════

async function verHistorialCliente(idCliente) {
  if (!document.getElementById('modalHistorialCliente')) {
    document.body.insertAdjacentHTML('beforeend', _buildModalHistorial());
    if (!document.getElementById('estilosHistorial')) {
      const style = document.createElement('style');
      style.id = 'estilosHistorial';
      style.textContent = _estilosHistorial();
      document.head.appendChild(style);
    }
  }

  const modal = document.getElementById('modalHistorialCliente');
  modal.classList.add('open');

  document.getElementById('hcAvatar').textContent    = '?';
  document.getElementById('hcNombre').textContent    = 'Cargando...';
  document.getElementById('hcDni').textContent       = '';
  document.getElementById('hcTelefono').textContent  = '';
  document.getElementById('hcRegistro').textContent  = '';
  document.getElementById('hcBodyMemb').innerHTML    = '<div class="hc-loading">Cargando...</div>';
  document.getElementById('hcBodyVentas').innerHTML  = '<div class="hc-loading">Cargando...</div>';
  document.getElementById('hcBodyAsist').innerHTML   = '<div class="hc-loading">Cargando...</div>';
  document.getElementById('hcBodyCaja').innerHTML    = '<div class="hc-loading">Cargando...</div>';
  document.getElementById('hcTotalPagado').textContent = '—';

  modal.dataset.idCliente = idCliente;

  await _cargarHistorial(idCliente);
}

async function _cargarHistorial(idCliente, fechaInicio = '', fechaFin = '') {
  try {
    let url = `/api/clientes/${idCliente}/historial`;
    const params = [];
    if (fechaInicio) params.push(`fecha_inicio=${fechaInicio}`);
    if (fechaFin)    params.push(`fecha_fin=${fechaFin}`);
    if (params.length) url += '?' + params.join('&');

    const data = await api('GET', url);
    _renderHistorial(data);
  } catch (e) {
    ['hcBodyMemb','hcBodyVentas','hcBodyAsist','hcBodyCaja'].forEach(id => {
      document.getElementById(id).innerHTML =
        `<div style="color:#c62828;padding:16px">${e.message}</div>`;
    });
  }
}

function _renderHistorial(data) {
  const { cliente, membresias, ventas, asistencias, flujo_caja, total_pagado } = data;

  const iniciales = (`${cliente.nombre} ${cliente.apellido}`)
    .split(' ').map(w => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();
  document.getElementById('hcAvatar').textContent   = iniciales;
  document.getElementById('hcNombre').textContent   = `${cliente.nombre} ${cliente.apellido}`;
  document.getElementById('hcDni').textContent      = `DNI: ${cliente.dni}`;
  document.getElementById('hcTelefono').textContent = cliente.telefono ? `📞 ${cliente.telefono}` : '';
  document.getElementById('hcRegistro').textContent = `Registrado: ${formatFechaLargaHist(cliente.fecha_registro)}`;
  document.getElementById('hcTotalPagado').textContent = `S/ ${parseFloat(total_pagado || 0).toFixed(2)}`;

  // ── Membresías ──
  // Actualizar contador en el título de la sección
  const hcTitleMemb = document.querySelector('#modalHistorialCliente .hc-section-title');
  if (hcTitleMemb) {
    const countBadge = hcTitleMemb.querySelector('.hc-count-badge');
    if (countBadge) countBadge.textContent = membresias.length;
    else hcTitleMemb.insertAdjacentHTML('beforeend',
      `<span class="hc-count-badge" style="margin-left:8px;background:#7c4dff;color:#fff;padding:1px 8px;border-radius:10px;font-size:11px;font-weight:700">${membresias.length}</span>`);
  }

  const contMemb = document.getElementById('hcBodyMemb');
  contMemb.style.maxHeight = '';
  contMemb.style.overflowY = '';
  contMemb.style.overflowX = '';
  if (!membresias.length) {
    contMemb.innerHTML = '<div class="hc-empty">Sin matrículas registradas</div>';
  } else {
    const tipoLabel      = { nuevo: 'Nuevo', renovacion: 'Renovación', interdiario: 'Interdiario' };
    const metodoPagoLbl  = { efectivo: 'Efectivo', yape: 'Yape', plin: 'Plin', transferencia: 'Transferencia' };
    const estadoCuotaMap = {
      pagado:    { cls: 'hc-badge-activa',  label: 'Pagado'    },
      pendiente: { cls: 'hc-badge-otro',    label: 'Pendiente' },
      vencido:   { cls: 'hc-badge-vencida', label: 'Vencido'   },
    };

    // Ordenar descendente por fecha_inicio (más reciente primero)
    const membOrdenadas = [...membresias].sort((a, b) => {
      const fa = a.fecha_inicio ? new Date(a.fecha_inicio) : new Date(0);
      const fb = b.fecha_inicio ? new Date(b.fecha_inicio) : new Date(0);
      return fb - fa;
    });

    const filas = membOrdenadas.map((m, idx) => {
      const nroMemb   = membOrdenadas.length - idx;
      const hoyH      = new Date(); hoyH.setHours(0,0,0,0);
      const fechaFinM = m.fecha_fin ? new Date(m.fecha_fin.split('T')[0] + 'T12:00:00') : null;
      const estadoEfM = (m.estado === 'activa' && fechaFinM && fechaFinM < hoyH) ? 'vencida' : m.estado;
      const estadoMap = {
        activa:    { cls: 'hc-badge-activa',    label: 'ACTIVA'    },
        vencida:   { cls: 'hc-badge-vencida',   label: 'VENCIDA'   },
        congelada: { cls: 'hc-badge-congelada', label: 'CONGELADA' },
        anulada:   { cls: 'hc-badge-anulada',   label: 'ANULADA'   },
      };
      const badgeInfo = estadoMap[estadoEfM] || { cls: 'hc-badge-otro', label: (estadoEfM || '').toUpperCase() };
      const montoStr  = m.monto_total ? `S/ ${parseFloat(m.monto_total).toFixed(2)}` : '—';
      const saldoPend = parseFloat(m.saldo_pendiente || 0);
      const saldoStr  = saldoPend > 0
        ? `<br><small style="color:#c62828;font-size:10px;font-weight:600">Saldo: S/ ${saldoPend.toFixed(2)}</small>`
        : `<br><small style="color:#2e7d32;font-size:10px">Al día ✓</small>`;

      // ── Cuotas de pago (fila expandible) ──────────────────────────────────
      const cuotas  = Array.isArray(m.cuotas) ? m.cuotas : [];
      const rowId   = `hcCuotas_${m.id_membresia}`;
      const totPag  = cuotas
        .filter(q => q.estado_cuota === 'pagado')
        .reduce((s, q) => s + parseFloat(q.monto || 0), 0);

      let cuotasInnerHtml;
      if (!cuotas.length) {
        cuotasInnerHtml = `<td colspan="8" style="padding:12px 24px;background:#fafafa;color:#aaa;font-size:12px;font-style:italic;border-bottom:2px solid #ede7f6">
            Sin cuotas registradas para esta matrícula
          </td>`;
      } else {
        const filasCuotas = cuotas.map(q => {
          const cInfo  = estadoCuotaMap[q.estado_cuota] || { cls: 'hc-badge-otro', label: q.estado_cuota };
          const metLbl = metodoPagoLbl[q.metodo_pago] || (q.metodo_pago
            ? q.metodo_pago.charAt(0).toUpperCase() + q.metodo_pago.slice(1) : '—');
          const fPago  = q.fecha_pago ? formatFechaLargaHist(q.fecha_pago) : '—';
          return `<tr style="background:#f9f6ff">
            <td style="padding:7px 10px 7px 36px;font-size:11px;color:#7c4dff;font-weight:600">↳ Cuota ${q.num_cuota}</td>
            <td style="padding:7px 10px;font-size:12px;font-weight:700;color:#0f3460">S/ ${parseFloat(q.monto || 0).toFixed(2)}</td>
            <td style="padding:7px 10px;font-size:12px">${fPago}</td>
            <td style="padding:7px 10px"><span class="hc-badge ${cInfo.cls}" style="font-size:9px">${cInfo.label}</span></td>
            <td style="padding:7px 10px;font-size:11px;color:#555">${metLbl}</td>
            <td style="padding:7px 10px;font-size:11px;color:#888">${q.num_comprobante || '—'}</td>
            <td colspan="2"></td>
          </tr>`;
        }).join('');

        cuotasInnerHtml = `<td colspan="8" style="padding:0;border-bottom:2px solid #ede7f6">
            <table style="width:100%;border-collapse:collapse">
              <thead><tr style="background:#ede7f6">
                <th style="padding:6px 10px 6px 36px;font-size:10px;font-weight:700;color:#7c4dff;text-transform:uppercase;letter-spacing:.4px;text-align:left">Cuota</th>
                <th style="padding:6px 10px;font-size:10px;font-weight:700;color:#7c4dff;text-transform:uppercase;letter-spacing:.4px;text-align:left">Monto</th>
                <th style="padding:6px 10px;font-size:10px;font-weight:700;color:#7c4dff;text-transform:uppercase;letter-spacing:.4px;text-align:left">Fecha Pago</th>
                <th style="padding:6px 10px;font-size:10px;font-weight:700;color:#7c4dff;text-transform:uppercase;letter-spacing:.4px;text-align:left">Estado</th>
                <th style="padding:6px 10px;font-size:10px;font-weight:700;color:#7c4dff;text-transform:uppercase;letter-spacing:.4px;text-align:left">Método</th>
                <th style="padding:6px 10px;font-size:10px;font-weight:700;color:#7c4dff;text-transform:uppercase;letter-spacing:.4px;text-align:left">Comprobante</th>
                <th colspan="2"></th>
              </tr></thead>
              <tbody>${filasCuotas}</tbody>
              <tfoot><tr style="background:#f3e5f5">
                <td colspan="8" style="padding:6px 20px;font-size:11px;font-weight:700;color:#6a1b9a;text-align:right">
                  Total pagado: <strong>S/ ${totPag.toFixed(2)}</strong>
                  &nbsp;·&nbsp; ${cuotas.filter(q => q.estado_cuota === 'pagado').length} de ${cuotas.length} cuota(s) abonada(s)
                </td>
              </tr></tfoot>
            </table>
          </td>`;
      }

      const btnCuotasLabel = cuotas.length
        ? `<i class="bi bi-chevron-down" id="hcCuotasIcon_${m.id_membresia}" style="transition:transform .2s"></i> ${cuotas.length} cuota(s)`
        : `<i class="bi bi-dash"></i> Sin cuotas`;

      return `
        <tr class="hc-memb-row" onclick="hcToggleCuotas(${m.id_membresia})" style="cursor:pointer">
          <td style="text-align:center;font-weight:700;color:#7c4dff;font-size:13px">#${nroMemb}</td>
          <td>
            <strong>${m.plan_nombre}</strong>
            <br><small style="color:#888;font-size:10px">${tipoLabel[m.tipo_ingreso] || m.tipo_ingreso || ''}</small>
          </td>
          <td style="font-size:12px;white-space:nowrap">
            ${formatFechaLargaHist(m.fecha_inicio)}<br>
            <span style="color:#0f3460;font-weight:600">${formatFechaLargaHist(m.fecha_fin)}</span>
          </td>
          <td><span class="hc-badge ${badgeInfo.cls}">${badgeInfo.label}</span></td>
          <td style="font-size:12px">${montoStr}${saldoStr}</td>
          <td style="font-size:11px;color:#555;max-width:80px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${m.asesor || '—'}">${m.asesor || '—'}</td>
          <td>
            <button class="hc-btn-cuotas" title="Ver cuotas de pago"
              onclick="event.stopPropagation();hcToggleCuotas(${m.id_membresia})">
              ${btnCuotasLabel}
            </button>
          </td>
          <td>
            <button class="hc-btn-boleta" title="Ver comprobante"
              onclick="event.stopPropagation();verBoletaMembresia(${m.id_membresia})">
              <i class="bi bi-printer"></i>
            </button>
          </td>
        </tr>
        <tr id="${rowId}" style="display:none">${cuotasInnerHtml}</tr>`;
    }).join('');

    // Thead fijo fuera del scroll + div scrollable para el tbody.
    // Esto evita que las filas "traspasen" el encabezado al hacer scroll.
    // Altura del wrapper scrollable: 3 filas + ½ ≈ 224px (scroll hint visual).
    contMemb.style.maxHeight = '';
    contMemb.style.overflowY = '';
    contMemb.style.overflowX = '';
    contMemb.innerHTML = `
      <style>
        #hcScrollBody::-webkit-scrollbar { width: 5px; }
        #hcScrollBody::-webkit-scrollbar-track { background: #f5f5f5; }
        #hcScrollBody::-webkit-scrollbar-thumb { background: #d1c4e9; border-radius: 10px; }
        #hcScrollBody::-webkit-scrollbar-thumb:hover { background: #b39ddb; }
      </style>
      <table class="hc-table" style="table-layout:fixed;width:100%">
        <colgroup>
          <col style="width:44px"><col style="width:140px"><col style="width:110px">
          <col style="width:90px"><col style="width:90px"><col style="width:70px">
          <col style="width:110px"><col style="width:54px">
        </colgroup>
        <thead>
          <tr>
            <th>#</th><th>Plan</th><th>Período</th><th>Estado</th><th>Monto</th><th>Asesor</th><th>Cuotas</th><th>Boleta</th>
          </tr>
        </thead>
      </table>
      <div id="hcScrollBody"
        style="max-height:224px;overflow-y:auto;overflow-x:hidden;scrollbar-width:thin;scrollbar-color:#d1c4e9 #f5f5f5">
        <table class="hc-table" style="table-layout:fixed;width:100%">
          <colgroup>
            <col style="width:44px"><col style="width:140px"><col style="width:110px">
            <col style="width:90px"><col style="width:90px"><col style="width:70px">
            <col style="width:110px"><col style="width:54px">
          </colgroup>
          <tbody>${filas}</tbody>
        </table>
      </div>`;
  }

  // ── Ventas de productos ──
  const contVentas = document.getElementById('hcBodyVentas');
  if (!ventas || !ventas.length) {
    contVentas.innerHTML = '<div class="hc-empty">Sin ventas registradas</div>';
  } else {
    contVentas.innerHTML = `
      <table class="hc-table">
        <thead><tr>
          <th>Fecha</th><th>Monto</th><th>Método</th><th>Boleta</th>
        </tr></thead>
        <tbody>
          ${ventas.map(v => {
            const fv = v.fecha
              ? new Date(v.fecha).toLocaleString('es-PE', {
                  day:'2-digit', month:'2-digit', year:'numeric',
                  hour:'2-digit', minute:'2-digit'
                })
              : '—';
            const metodo = v.metodo_pago
              ? v.metodo_pago.charAt(0).toUpperCase() + v.metodo_pago.slice(1)
              : '—';
            return `<tr>
              <td style="font-size:12px;color:#555">${fv}</td>
              <td><strong>S/. ${parseFloat(v.monto || 0).toFixed(2)}</strong></td>
              <td style="font-size:12px">${metodo}</td>
              <td>
                <button class="hc-btn-boleta" title="Imprimir boleta venta"
                  onclick="verBoletaVenta(${v.id_venta})">
                  <i class="bi bi-printer"></i>
                </button>
              </td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>`;
  }

  // ── Asistencias ──
  const contAsist = document.getElementById('hcBodyAsist');
  if (!asistencias.length) {
    contAsist.innerHTML = '<div class="hc-empty">Sin asistencias registradas</div>';
  } else {
    contAsist.innerHTML = `
      <table class="hc-table">
        <thead><tr>
          <th>Nro</th><th>Fecha Asistencia</th><th>Hora Entrada</th><th>Día</th>
        </tr></thead>
        <tbody>
          ${asistencias.map((a, i) => `
            <tr class="${i % 2 === 0 ? '' : 'hc-tr-alt'}">
              <td style="text-align:center;font-weight:700;color:#7c4dff">${i + 1}</td>
              <td>${a.fecha_fmt || formatFechaLargaHist(a.fecha_hora)}</td>
              <td><strong>${a.hora_fmt || '—'}</strong></td>
              <td style="color:#666">${(a.dia_semana || '').trim()}</td>
            </tr>`).join('')}
        </tbody>
      </table>`;
  }

  // ── Flujo de caja ──
  const contCaja = document.getElementById('hcBodyCaja');
  if (!flujo_caja.length) {
    contCaja.innerHTML = '<div class="hc-empty">Sin pagos registrados</div>';
  } else {
    contCaja.innerHTML = `
      <table class="hc-table">
        <thead><tr>
          <th>Fecha y Hora</th><th>Concepto / Referencia</th><th>Método de Pago</th><th>Monto Pagado</th>
        </tr></thead>
        <tbody>
          ${flujo_caja.map(f => {
            const badgeColor = f.tipo === 'MATRICULA'
              ? 'background:#ede7f6;color:#6a1b9a'
              : 'background:#e3f2fd;color:#1565c0';
            const fechaHora = f.fecha_hora
              ? new Date(f.fecha_hora).toLocaleString('es-PE', {
                  day:'2-digit', month:'2-digit', year:'numeric',
                  hour:'2-digit', minute:'2-digit'
                })
              : f.fecha || '—';
            return `<tr>
              <td style="font-size:12px;color:#666">${fechaHora}</td>
              <td>
                <span style="display:inline-block;padding:2px 8px;border-radius:10px;font-size:10px;font-weight:700;margin-right:4px;${badgeColor}">
                  ${f.tipo}
                </span>
                ${f.concepto}
              </td>
              <td style="font-size:12px;color:#555">${(f.metodo_pago||'—').charAt(0).toUpperCase()+(f.metodo_pago||'').slice(1)}</td>
              <td style="font-weight:700;color:#0f3460">S/. ${parseFloat(f.monto_pagado||0).toFixed(2)}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
      <div class="hc-total-row">
        TOTAL PAGADO POR EL CLIENTE (EN ESTE PERIODO):
        <strong style="color:#c62828;margin-left:8px">S/ ${parseFloat(total_pagado||0).toFixed(2)}</strong>
      </div>`;
  }
}

function filtrarHistorial() {
  const modal   = document.getElementById('modalHistorialCliente');
  const id      = modal?.dataset.idCliente;
  const fi      = document.getElementById('hcFechaInicio')?.value || '';
  const ff      = document.getElementById('hcFechaFin')?.value || '';
  if (!id) return;
  _cargarHistorial(id, fi, ff);
}

function verBoletaMembresia(idMembresia) {
  alert(`Boleta membresía #${idMembresia} — función de impresión próximamente`);
}

function verBoletaVenta(idVenta) {
  alert(`Boleta venta #${idVenta} — función de impresión próximamente`);
}

function _buildModalHistorial() {
  return `
  <div class="modal-overlay" id="modalHistorialCliente" style="z-index:1100">
    <div class="modal-box" style="width:960px;max-width:98vw;max-height:94vh;overflow-y:auto;padding:0">

      <!-- HEADER con datos del cliente -->
      <div style="background:linear-gradient(135deg,#0f3460 0%,#16213e 100%);padding:20px 24px 16px;color:#fff;position:relative;border-radius:12px 12px 0 0">
        <button onclick="document.getElementById('modalHistorialCliente').classList.remove('open')"
          style="position:absolute;top:14px;right:16px;background:rgba(255,255,255,.15);border:none;color:#fff;width:30px;height:30px;border-radius:50%;cursor:pointer;font-size:16px;display:flex;align-items:center;justify-content:center">✕</button>
        <div style="display:flex;align-items:center;gap:14px">
          <div style="width:52px;height:52px;border-radius:50%;background:rgba(255,255,255,.15);display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:700;flex-shrink:0" id="hcAvatar">?</div>
          <div>
            <div style="font-size:18px;font-weight:800;letter-spacing:-.3px" id="hcNombre">—</div>
            <div style="font-size:13px;opacity:.8;margin-top:2px">
              <span id="hcDni"></span>
              &nbsp;·&nbsp;<span id="hcTelefono"></span>
            </div>
            <div style="font-size:11px;opacity:.6;margin-top:2px" id="hcRegistro"></div>
          </div>
        </div>
        <!-- Filtro de fechas -->
        <div style="display:flex;gap:10px;margin-top:14px;align-items:center;flex-wrap:wrap">
          <i class="bi bi-funnel" style="opacity:.7"></i>
          <span style="font-size:12px;opacity:.7">Filtrar por fechas:</span>
          <input type="date" id="hcFechaInicio" class="hc-input-fecha" placeholder="Desde">
          <span style="opacity:.5">—</span>
          <input type="date" id="hcFechaFin" class="hc-input-fecha" placeholder="Hasta">
          <button onclick="filtrarHistorial()" class="hc-btn-filtrar">
            <i class="bi bi-search me-1"></i>Filtrar
          </button>
          <button onclick="limpiarFiltroHistorial()" class="hc-btn-clear">
            <i class="bi bi-x-circle me-1"></i>Limpiar
          </button>
        </div>
      </div>

      <!-- BODY con secciones -->
      <div style="padding:20px 24px">

        <!-- FILA 1: Matrículas (fila completa) -->
        <div class="hc-section">
          <div class="hc-section-title">
            <i class="bi bi-person-badge me-2" style="color:#7c4dff"></i>Historial de Matrículas
            <button class="hc-section-toggle" style="float:right" onclick="hcToggle('hcBodyMemb')" title="Comprimir/Expandir">
              <i id="hcToggleIconMemb" class="bi bi-dash-lg"></i>
            </button>
          </div>
          <div id="hcBodyMemb" class="hc-loading">Cargando...</div>
        </div>

        <!-- FILA 2: Ventas -->
        <div class="hc-section" style="margin-top:16px">
          <div class="hc-section-title">
            <i class="bi bi-cart3 me-2" style="color:#e65100"></i>Historial de Ventas
            <button class="hc-section-toggle" style="float:right" onclick="hcToggle('hcBodyVentas')" title="Comprimir/Expandir">
              <i id="hcToggleIconVentas" class="bi bi-dash-lg"></i>
            </button>
          </div>
          <div id="hcBodyVentas" class="hc-loading">Cargando...</div>
        </div>

        <!-- FILA 2: Asistencias -->
        <div class="hc-section" style="margin-top:16px">
          <div class="hc-section-title">
            <i class="bi bi-calendar-check me-2" style="color:#26a69a"></i>Historial de Asistencias
            <button class="hc-section-toggle" style="float:right" onclick="hcToggle('hcBodyAsist')" title="Comprimir/Expandir">
              <i id="hcToggleIconAsist" class="bi bi-dash-lg"></i>
            </button>
          </div>
          <div id="hcBodyAsist" class="hc-loading">Cargando...</div>
        </div>

        <!-- FILA 3: Flujo de caja -->
        <div class="hc-section" style="margin-top:16px">
          <div class="hc-section-title">
            <i class="bi bi-cash-stack me-2" style="color:#c62828"></i>Historial General de Pagos (Flujo de Caja)
            <button class="hc-section-toggle" style="float:right" onclick="hcToggle('hcBodyCaja')" title="Comprimir/Expandir">
              <i id="hcToggleIconCaja" class="bi bi-dash-lg"></i>
            </button>
          </div>
          <div id="hcBodyCaja" class="hc-loading">Cargando...</div>
        </div>

      </div>

      <!-- FOOTER -->
      <div style="padding:14px 24px;border-top:1px solid #eee;display:flex;justify-content:space-between;align-items:center;background:#fafafa;border-radius:0 0 12px 12px">
        <div style="font-size:13px;color:#555">
          Total pagado (periodo):
          <strong id="hcTotalPagado" style="color:#c62828;font-size:15px;margin-left:6px">S/ 0.00</strong>
        </div>
        <button onclick="document.getElementById('modalHistorialCliente').classList.remove('open')"
          style="padding:8px 20px;background:#0f3460;color:#fff;border:none;border-radius:8px;cursor:pointer;font-size:13px;font-weight:600">
          Volver al listado de clientes
        </button>
      </div>
    </div>
  </div>`;
}

function limpiarFiltroHistorial() {
  const fi = document.getElementById('hcFechaInicio');
  const ff = document.getElementById('hcFechaFin');
  if (fi) fi.value = '';
  if (ff) ff.value = '';
  const modal = document.getElementById('modalHistorialCliente');
  if (modal?.dataset.idCliente) _cargarHistorial(modal.dataset.idCliente);
}

// ── Toggle expandible de cuotas por matrícula ─────────────────────────────────
function hcToggleCuotas(idMembresia) {
  const row  = document.getElementById(`hcCuotas_${idMembresia}`);
  const icon = document.getElementById(`hcCuotasIcon_${idMembresia}`);
  if (!row) return;
  const abierto = row.style.display !== 'none';
  row.style.display = abierto ? 'none' : '';
  if (icon) icon.style.transform = abierto ? '' : 'rotate(180deg)';
}

function hcToggle(sectionId) {
  const el = document.getElementById(sectionId);
  if (!el) return;
  const collapse = el.style.display !== 'none';
  el.style.display = collapse ? 'none' : '';

  const iconMap = {
    hcBodyMemb:   'hcToggleIconMemb',
    hcBodyVentas: 'hcToggleIconVentas',
    hcBodyAsist:  'hcToggleIconAsist',
    hcBodyCaja:   'hcToggleIconCaja'
  };
  const icon = document.getElementById(iconMap[sectionId]);
  if (icon) icon.className = collapse ? 'bi bi-plus-lg' : 'bi bi-dash-lg';
}

function formatFechaLargaHist(f) {
  if (!f) return '—';
  const s = typeof f === 'string' ? f.split('T')[0] : (f instanceof Date ? f.toISOString().split('T')[0] : String(f));
  const d = new Date(s + 'T12:00:00');
  if (isNaN(d.getTime())) return f;
  return d.toLocaleDateString('es-PE', { day:'2-digit', month:'2-digit', year:'numeric' });
}

// ── ESTILOS CSS del modal historial ──────────────────────────────────────────
function _estilosHistorial() {
  return `
  /* ── Modal historial ── */
  .hc-section {
    border:1px solid #e8eaf0;border-radius:10px;overflow:hidden;
  }
  .hc-section-title {
    background:#f5f6fa;padding:10px 16px;font-weight:700;font-size:13px;
    color:#1a1a2e;border-bottom:1px solid #e8eaf0;display:flex;align-items:center;
  }
  .hc-section-toggle {
    background:none;border:none;cursor:pointer;color:#aaa;font-size:14px;
    margin-left:auto;padding:0 4px;
  }
  .hc-table {
    width:100%;border-collapse:collapse;font-size:13px;
  }
  .hc-table th {
    background:#f9f9f9;padding:9px 12px;text-align:left;
    font-size:11px;font-weight:700;color:#888;border-bottom:2px solid #eee;
    text-transform:uppercase;letter-spacing:.5px;
  }
  .hc-table td {
    padding:10px 12px;border-bottom:1px solid #f5f5f5;vertical-align:middle;
  }
  .hc-table tr:last-child td { border-bottom:none; }
  .hc-tr-alt { background:#fafbff; }
  .hc-loading {
    text-align:center;padding:24px;color:#aaa;font-size:13px;
  }
  .hc-empty {
    text-align:center;padding:20px;color:#bbb;font-size:13px;font-style:italic;
  }
  .hc-badge {
    display:inline-block;padding:3px 10px;border-radius:20px;
    font-size:10px;font-weight:700;letter-spacing:.4px;
  }
  .hc-badge-activa  { background:#e8f5e9;color:#2e7d32; }
  .hc-badge-vencida { background:#ffebee;color:#c62828; }
  .hc-badge-congelada { background:#e3f2fd;color:#1565c0; }
  .hc-badge-anulada { background:#f3e5f5;color:#6a1b9a; }
  .hc-badge-otro    { background:#f5f5f5;color:#616161; }
  .hc-btn-boleta {
    background:#f3e5f5;color:#6a1b9a;border:none;
    width:30px;height:30px;border-radius:8px;cursor:pointer;
    display:inline-flex;align-items:center;justify-content:center;
    font-size:14px;transition:background .15s;
  }
  .hc-btn-boleta:hover { background:#e1bee7; }
  .hc-btn-cuotas {
    display:inline-flex;align-items:center;gap:5px;
    background:#ede7f6;color:#7c4dff;border:1px solid #d1c4e9;
    padding:4px 10px;border-radius:7px;cursor:pointer;
    font-size:11px;font-weight:600;white-space:nowrap;
    transition:background .15s;
  }
  .hc-btn-cuotas:hover { background:#d1c4e9; }
  .hc-memb-row:hover { background:#f9f6ff; }
  .hc-total-row {
    padding:12px 16px;background:#fff8f8;border-top:2px solid #ffcdd2;
    font-size:13px;font-weight:600;color:#555;text-align:right;
  }
  .hc-input-fecha {
    padding:5px 10px;border:1px solid rgba(255,255,255,.3);border-radius:6px;
    background:rgba(255,255,255,.1);color:#fff;font-size:12px;
    outline:none;
  }
  .hc-input-fecha::-webkit-calendar-picker-indicator { filter:invert(1); }
  .hc-btn-filtrar {
    padding:5px 14px;background:#26a69a;color:#fff;border:none;
    border-radius:6px;cursor:pointer;font-size:12px;font-weight:600;
    transition:background .15s;
  }
  .hc-btn-filtrar:hover { background:#00897b; }
  .hc-btn-clear {
    padding:5px 12px;background:rgba(255,255,255,.15);color:#fff;border:none;
    border-radius:6px;cursor:pointer;font-size:12px;
    transition:background .15s;
  }
  .hc-btn-clear:hover { background:rgba(255,255,255,.25); }
  `;
}