// filters.js - ЕДИНСТВЕННОЕ место для этих функций

function normalizeMemoryType(v) {
  if (!v) return '';
  return String(v).trim().toUpperCase().match(/[A-Z]{1,3}/)?.[0] || '';
}

function filterRowsClient(rows, filters) {
  if (!filters || Object.keys(filters).length === 0) return rows.slice();

  const wanted = {};

  if (filters.manufacturer)
    wanted.manufacturer = filters.manufacturer.toUpperCase().split(',').map(s => s.trim());

  if (filters.memory_manufacturer)
    wanted.memory_manufacturer = filters.memory_manufacturer.toUpperCase().split(',').map(s => s.trim());

  if (filters.memory_type)
    wanted.memory_type = filters.memory_type.split(',').map(s => normalizeMemoryType(s));

  if (filters.capacity)
    wanted.capacity = filters.capacity.split(',').map(s => parseInt(s));

  if (filters.tech_process)
    wanted.tech_process = filters.tech_process.split(',').map(s => parseInt(s));

  if (filters.interface)
    wanted.interface = [filters.interface.toUpperCase().trim()];

  return rows.filter(row => {
    if (wanted.manufacturer && !wanted.manufacturer.includes(String(row.manufacturer).toUpperCase())) return false;
    if (wanted.memory_manufacturer && !wanted.memory_manufacturer.includes(String(row.memory_manufacturer).toUpperCase())) return false;
    
    if (wanted.memory_type) {
      const rv = normalizeMemoryType(row.memory_type);
      if (!wanted.memory_type.includes(rv)) return false;
    }
    
    if (wanted.capacity) {
      const min = row.capacity_min_gb ?? row.capacity_gb;
      const max = row.capacity_max_gb ?? row.capacity_gb;
      if (min == null || max == null) return false;
      const ok = wanted.capacity.some(c => c >= min && c <= max);
      if (!ok) return false;
    }

    if (wanted.tech_process) {
      let minNm = row.tech_process_min_nm;
      let maxNm = row.tech_process_max_nm;
      if (minNm == null && maxNm == null) {
        minNm = row.tech_process_nm;
        maxNm = row.tech_process_nm;
      }
      if (minNm == null || maxNm == null) return false;
      const ok = wanted.tech_process.some(tp => minNm <= tp && maxNm >= tp);
      if (!ok) return false;
    }

    if (wanted.interface && !wanted.interface.includes(String(row.interface).toUpperCase())) return false;
    return true;
  });
}

function initFilterToggles() {
  document.querySelectorAll('.filter-header-toggle').forEach(toggle => {
    // Убираем старые обработчики, чтобы не было дублирования
    toggle.removeEventListener('click', toggle._handler);
    
    // Создаём новый обработчик
    const handler = (e) => {
      e.stopPropagation();
      const group = toggle.closest('.filter-group');
      if (group) {
        group.classList.toggle('active');
        const arrow = toggle.querySelector('.arrow-icon');
        if (arrow) {
          arrow.style.transform = group.classList.contains('active') ? 'rotate(180deg)' : 'rotate(0deg)';
        }
      }
    };
    
    // Сохраняем обработчик, чтобы потом можно было удалить
    toggle._handler = handler;
    toggle.addEventListener('click', handler);
  });
}

// Автоматически инициализируем toggle при загрузке страницы
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initFilterToggles);
} else {
  initFilterToggles();
}


function renderFilterOptions(containerId, values) {
  const container = document.getElementById(containerId);
  if (!container) return;
  
  container.innerHTML = '';
  
  values.forEach(value => {
    if (value && value.trim()) {
      // Экранируем спецсимволы
      const safeValue = value.replace(/"/g, '&quot;');
      container.innerHTML += `
        <label class="filter-option">
          <input type="checkbox" value="${safeValue}">
          <span class="checkmark"></span>
          ${value}
        </label>
      `;
    }
  });
}

// Функция для загрузки опций фильтров
async function loadFilterOptions() {
  try {
    const res = await fetch(`${API_BASE}/filters`);
    const data = await res.json();
    
    if (data.manufacturers) {
      renderFilterOptions('manufacturer-options', data.manufacturers);
    }
    
    if (data.memoryManufacturers) {
      renderFilterOptions('memoryManufacturer-options', data.memoryManufacturers);
    }
    initFilterToggles();
    
  } catch (e) {
    console.error('Ошибка загрузки фильтров:', e);
  }

}