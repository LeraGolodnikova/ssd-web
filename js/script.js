let editingId = null;
async function loadTableData(data = null) {
  const tableBody = document.querySelector('#ssdTable tbody');
  const loader = document.getElementById('loader');

  if (!tableBody) return;

  loader.classList.remove('hidden'); // показать
  tableBody.innerHTML = '';

  try {
    if (!data) data = await loadAllSSD();

    if (!data.length) {
      tableBody.innerHTML = `<tr><td colspan="11" style="text-align:center">Нет данных</td></tr>`;
      updateTableInfo(0);
      return;
    }

    data.forEach((item, index) => {
      tableBody.innerHTML += `
        <tr>
          <td>${item.id}</td> 
          <td>${item.manufacturer ?? '—'}</td>
          <td>${item.series ?? '—'}</td>
          <td>${item.model ?? '—'}</td>
          <td>${item.interface ?? '—'}</td>
          <td>${item.form_factor ?? '—'}</td>
          <td>${formatRange(item.capacity_min_gb, item.capacity_max_gb, 'GB')}</td>
          <td>${item.controller ?? '—'}</td>
          <td>${item.memory_type ?? '—'}</td>
          <td>${item.memory_manufacturer ?? '—'}</td>
          <td>${formatRange(item.tech_process_min_nm ?? item.tech_process_nm, item.tech_process_max_nm ?? item.tech_process_nm)}</td>
          <td>${item.memory_capacity_gbit ?? '—'} Gbit</td>
          <td>
            <button class="edit-btn" data-id="${item.id}">✏️</button>
            <button class="delete-btn" data-id="${item.id}">🗑</button>
          </td>
        </tr>`;
    });

    updateTableInfo(data.length);

  } finally {
    loader.classList.add('hidden'); // скрыть
  }
}


document.addEventListener('click', (e) => {
  if (e.target.classList.contains('delete-btn')) {
    const id = e.target.dataset.id;
    deleteSSD(id);
  }
});



function openEditModal(data) {
  editingId = data.id;

  const form = document.getElementById('addRecordForm');

  form.manufacturer.value = data.manufacturer || '';
  form.series.value = data.series || '';
  form.model.value = data.model || '';
  form.interface.value = data.interface || '';
  form.form_factor.value = data.form_factor || '';
  form.capacity.value = data.capacity_min_gb || '';
  form.controller.value = data.controller || '';
  form.memory_type.value = data.memory_type || '';
  form.memory_manufacturer.value = data.memory_manufacturer || '';
  form.tech_process.value = data.tech_process_nm || '';
  form.memory_capacity.value = data.memory_capacity_gbit || '';

  document.getElementById('modalTitle').textContent = 'Редактировать SSD';

  document.getElementById('addRecordModal').classList.add('active');
}


document.addEventListener('click', async (e) => {
  if (e.target.classList.contains('edit-btn')) {
    const id = e.target.dataset.id;

    const res = await fetch(`http://localhost:3001/api/ssd/${id}`);
    const data = await res.json();

    openEditModal(data);
  }
});




async function deleteSSD(id) {
  if (!confirm('Удалить запись?')) return;

  const res = await fetch(`http://localhost:3001/api/ssd/${id}`, {
    method: 'DELETE'
  });

  if (!res.ok) {
    alert('Ошибка удаления');
    return;
  }

  loadTableData();
}





async function performSearch() {
  const q = document.getElementById('searchInput').value.trim();

  if (!q) {
    await loadTableData();
    return;
  }

  try {
    const response = await fetch(`${API_BASE}/ssd/search?q=${encodeURIComponent(q)}`);
    
    // Проверяем статус ответа
    if (!response.ok) {
      console.error('Сервер вернул ошибку:', response.status);
      await loadTableData();
      return;
    }
    
    const results = await response.json();
    
    // Проверяем, что results - массив
    if (!Array.isArray(results)) {
      console.error('Поиск вернул не массив:', results);
      await loadTableData();
      return;
    }
    
    console.log('Найдено результатов:', results.length);
    await loadTableData(results);
  } catch (e) {
    console.error('Ошибка поиска:', e);
    await loadTableData();
  }
}



function getSelectedFiltersForAPI() {
  const f = {};
  const map = {
    manufacturer: '#manufacturer-options',
    capacity: '#capacity-options',
    memory_type: '#memoryType-options',
    tech_process: '#techProcess-options',
    memory_manufacturer: '#memoryManufacturer-options'
  };

  for (const key in map) {
    const selected = [...document.querySelectorAll(`${map[key]} input:checked`)]
      .map(i => i.value);
    if (selected.length) f[key] = selected.join(',');
  }
  return f;
}

async function applyFilters() {
  const selected = getSelectedFiltersForAPI();

  if (!Object.keys(selected).length) {
    await loadTableData();
    return closeFilterMenu();
  }

  const { tech_process, ...serverFilters } = selected;

  let results = [];

  try {
    results = await loadAllSSD();

    // 🔥 ВАЖНО: проверка
    if (!Array.isArray(results)) {
      console.error('Сервер вернул не массив:', results);
      results = [];
    }

  } catch (e) {
    console.error('Ошибка фильтрации:', e);
    results = [];
  }

  results = filterRowsClient(results, selected);

  await loadTableData(results);
  closeFilterMenu();
}


async function clearFilters() {
  document.querySelectorAll('.filter-option input').forEach(c => c.checked = false);
  await loadTableData();
  closeFilterMenu();
}

function updateTableInfo(count) {
  const info = document.querySelector('.table-info');
  if (info) info.textContent = `Показано ${count} устройств`;
}

(function () {
  const modal = document.getElementById('addRecordModal');
  const openBtn = document.getElementById('openAddModalBtn');
  const closeBtn = document.getElementById('closeModalBtn');
  const cancelBtn = document.getElementById('cancelModalBtn');
  const backdrop = document.getElementById('modalBackdrop');
  const form = document.getElementById('addRecordForm');
  const errorBox = document.getElementById('addFormError');

  function open() { modal.classList.add('active'); }
  function close() { modal.classList.remove('active'); form.reset(); errorBox.textContent = ''; }

  if (openBtn) openBtn.addEventListener('click', open);
  if (closeBtn) closeBtn.addEventListener('click', close);
  if (cancelBtn) cancelBtn.addEventListener('click', close);
  if (backdrop) backdrop.addEventListener('click', close);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const fd = new FormData(form);
    const payload = Object.fromEntries(fd.entries());

    payload.capacity = Number(payload.capacity);
    payload.tech_process = Number(payload.tech_process);
    payload.memory_capacity = Number(payload.memory_capacity);

    let url = `http://localhost:3001/api/ssd`;
    let method = 'POST';

    if (editingId) {
      url = `${API_BASE}/ssd/${editingId}`;
      method = 'PUT';
    }

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!res.ok) { errorBox.textContent = 'Ошибка добавления'; return; }

    close();
    editingId = null;
    loadTableData();
  });
})();

function formatRange(min, max, unit = '') {
  if (min == null && max == null) return '—';
  if (min != null && max != null && min !== max) {
    return `${min}–${max}${unit ? ' ' + unit : ''}`;
  }
  return `${min ?? max}${unit ? ' ' + unit : ''}`;
}

function intersectsRange(minA, maxA, minB, maxB) {
  return minA <= maxB && maxA >= minB;
}





document.addEventListener('DOMContentLoaded', () => {

  const filterTab = document.getElementById('filterTab');
  const filterMenu = document.getElementById('filterMenu');
  const searchInput = document.getElementById('searchInput');
  const searchBtn = document.getElementById('searchBtn');
  const applyBtn = document.getElementById('applyFilters');
  const clearBtn = document.getElementById('clearFilters');
  const importBtn = document.getElementById('importDataBtn');


  const VISIBLE_OFFSET = 0;

  /* --- меню фильтров --- */
  function closeFilterMenu() {
    filterMenu.classList.remove('active');
    filterTab.classList.remove('open');
    filterTab.style.transform = `translateX(-${VISIBLE_OFFSET}px)`;
  }

  if (filterTab && filterMenu) {
    filterTab.addEventListener('click', (e) => {
      e.stopPropagation();
      const opened = filterMenu.classList.toggle('active');
      filterTab.classList.toggle('open', opened);

      const menuWidth = filterMenu.offsetWidth || 350;
      const shift = opened ? (menuWidth - VISIBLE_OFFSET) : -VISIBLE_OFFSET;
      filterTab.style.transform = `translateX(${shift}px)`;
    });

    document.addEventListener('click', (e) => {
      if (!filterMenu.contains(e.target) && !filterTab.contains(e.target)) {
        closeFilterMenu();
      }
    });
  }

  /* --- поиск --- */
  if (searchBtn) searchBtn.addEventListener('click', performSearch);
  if (searchInput) {
    searchInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') performSearch();
    });
  }

  /* --- фильтры --- */
  if (applyBtn) applyBtn.addEventListener('click', applyFilters);
  if (clearBtn) clearBtn.addEventListener('click', clearFilters);

  /* --- импорт --- */
  if (importBtn) {
    importBtn.addEventListener('click', async () => {
      importBtn.disabled = true;
      importBtn.textContent = 'Импорт...';

      try {
        const res = await fetch('http://localhost:3001/api/import', {
          method: 'POST'
        });

        if (!res.ok) {
          alert('Ошибка импорта данных');
          return;
        }

        await loadTableData();
        await loadFilterOptions();

        alert('Данные успешно обновлены');
      } catch (e) {
        console.error(e);
        alert('Ошибка соединения с сервером');
      } finally {
        importBtn.disabled = false;
        importBtn.textContent = 'Обновить данные';
      }
    });
  }

  /* --- ВОТ САМОЕ ВАЖНОЕ --- */
  loadTableData();
  loadFilterOptions();


  // Кнопка экспорта SSD
  const exportBtn = document.getElementById('exportDataBtn');
  if (exportBtn) {
    exportBtn.addEventListener('click', async () => {
      exportBtn.disabled = true;
      exportBtn.textContent = 'Экспорт...';
      
      try {
        const response = await fetch(`${API_BASE}/export/ssd`);
        if (!response.ok) {
          throw new Error('Ошибка экспорта');
        }
        
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'ssds.xlsx';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        
        alert('Экспорт завершён');
      } catch (error) {
        console.error('Ошибка:', error);
        alert('Ошибка при экспорте данных');
      } finally {
        exportBtn.disabled = false;
        exportBtn.textContent = '📥 Экспорт в Excel';
      }
    });
  }


  
});



