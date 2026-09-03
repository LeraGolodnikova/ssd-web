let editingId = null;
let currentTab = 'descriptions';
let allUtilities = [];
let allUtilityFiles = [];

async function loadUtilitiesTable(searchTerm = '') {
  const tbody = document.querySelector('#utilitiesTable tbody');
  const loader = document.getElementById('descriptionsLoader');
  const info = document.getElementById('descriptionsInfo');

  if (!tbody) return;

  loader.classList.remove('hidden');
  tbody.innerHTML = '';

  try {
    let data;
    if (searchTerm) {
      data = allUtilities.filter(item => 
        item.manufacturer?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.utility_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.note?.toLowerCase().includes(searchTerm.toLowerCase())
      );
    } else {
      const res = await fetch(`${API_BASE}/utilities`);
      data = await res.json();
      allUtilities = data;
    }

    if (!data.length) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center">Нет данных</td></tr>';
      info.textContent = 'Показано 0 записей';
      return;
    }

    data.forEach(item => {
      tbody.innerHTML += `
        <tr>
          <td>${item.id}</td>
          <td>${item.manufacturer || '—'}</td>
          <td>${item.utility_name || '—'}</td>
          <td>${item.note || '—'}</td>
          <td>
            <button class="edit-util-btn" data-id="${item.id}">✏️</button>
            <button class="delete-util-btn" data-id="${item.id}">🗑</button>
           </td>
         </tr>
      `;
    });

    info.textContent = `Показано ${data.length} записей`;
  } catch (error) {
    console.error('Ошибка:', error);
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center">Ошибка загрузки</td></tr>';
  } finally {
    loader.classList.add('hidden');
  }
}

async function loadUtilityFilesTable(searchTerm = '') {
  const tbody = document.querySelector('#utilityFilesTable tbody');
  const loader = document.getElementById('filesLoader');
  const info = document.getElementById('filesInfo');

  if (!tbody) return;

  loader.classList.remove('hidden');
  tbody.innerHTML = '';

  try {
    let data;
    if (searchTerm) {
      data = allUtilityFiles.filter(item => 
        item.manufacturer?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.relative_path?.toLowerCase().includes(searchTerm.toLowerCase())
      );
    } else {
      const res = await fetch(`${API_BASE}/utility-files`);
      data = await res.json();
      allUtilityFiles = data;
    }

    if (!data.length) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center">Нет данных</td></tr>';
      info.textContent = 'Показано 0 записей';
      return;
    }

    data.forEach(item => {
      tbody.innerHTML += `
        <tr>
          <td>${item.id}</td>
          <td>${item.manufacturer || '—'}</td>
          <td>${item.relative_path || '—'}</td>
          <td>${item.scanned_at ? new Date(item.scanned_at).toLocaleString() : '—'}</td>
          <td>
            <button class="delete-file-btn" data-id="${item.id}">🗑</button>
           </td>
         </tr>
      `;
    });

    info.textContent = `Показано ${data.length} записей`;
  } catch (error) {
    console.error('Ошибка:', error);
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center">Ошибка загрузки</td></tr>';
  } finally {
    loader.classList.add('hidden');
  }
}

// Функция поиска
async function performSearch() {
  const q = document.getElementById('searchInput').value.trim();
  if (currentTab === 'descriptions') {
    if (!q) {
      await loadUtilitiesTable();
    } else {
      await loadUtilitiesTable(q);
    }
  } else {
    if (!q) {
      await loadUtilityFilesTable();
    } else {
      await loadUtilityFilesTable(q);
    }
  }
}

async function importUtilitiesExcel() {
  const btn = document.getElementById('importUtilitiesExcelBtn');
  btn.disabled = true;
  btn.textContent = 'Импорт...';

  try {
    const res = await fetch(`${API_BASE}/import/utilities-excel`, { method: 'POST' });
    if (!res.ok) throw new Error('Ошибка импорта');
    
    alert('Импорт утилит из Excel завершён');
    await loadUtilitiesTable();
  } catch (error) {
    console.error(error);
    alert('Ошибка импорта утилит');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Импорт из Excel';
  }
}

async function scanUtilities() {
  const btn = document.getElementById('scanUtilitiesBtn');
  btn.disabled = true;
  btn.textContent = 'Сканирование...';

  try {
    const res = await fetch(`${API_BASE}/scan/utilities`, { method: 'POST' });
    if (!res.ok) throw new Error('Ошибка сканирования');
    
    alert('Сканирование папок с утилитами завершено');
    await loadUtilityFilesTable();
  } catch (error) {
    console.error(error);
    alert('Ошибка сканирования');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Сканировать папки';
  }
}

async function deleteUtility(id) {
  if (!confirm('Удалить запись?')) return;
  
  try {
    const res = await fetch(`${API_BASE}/utilities/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Ошибка удаления');
    await loadUtilitiesTable();
  } catch (error) {
    console.error(error);
    alert('Ошибка удаления');
  }
}

async function deleteUtilityFile(id) {
  if (!confirm('Удалить запись о файле утилиты?')) return;
  
  try {
    const res = await fetch(`${API_BASE}/utility-files/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Ошибка удаления');
    await loadUtilityFilesTable();
  } catch (error) {
    console.error(error);
    alert('Ошибка удаления');
  }
}

async function saveUtility(event) {
  event.preventDefault();
  const form = event.target;
  const formData = new FormData(form);
  const payload = Object.fromEntries(formData.entries());
  
  const url = editingId ? `${API_BASE}/utilities/${editingId}` : `${API_BASE}/utilities`;
  const method = editingId ? 'PUT' : 'POST';
  
  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    
    if (!res.ok) throw new Error('Ошибка сохранения');
    
    closeModal();
    await loadUtilitiesTable();
  } catch (error) {
    document.getElementById('formError').textContent = error.message;
  }
}

function openAddModal() {
  editingId = null;
  document.getElementById('modalTitle').textContent = 'Добавить утилиту';
  document.getElementById('editForm').reset();
  document.getElementById('editModal').classList.add('active');
}

function openEditModal(data) {
  editingId = data.id;
  document.getElementById('modalTitle').textContent = 'Редактировать утилиту';
  const form = document.getElementById('editForm');
  form.manufacturer.value = data.manufacturer || '';
  form.utility_name.value = data.utility_name || '';
  form.note.value = data.note || '';
  document.getElementById('editModal').classList.add('active');
}

function closeModal() {
  document.getElementById('editModal').classList.remove('active');
  document.getElementById('formError').textContent = '';
}

document.querySelectorAll('.tab-sub').forEach(tab => {
  tab.addEventListener('click', () => {
    const tabName = tab.dataset.tab;
    currentTab = tabName;
    
    document.querySelectorAll('.tab-sub').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    
    tab.classList.add('active');
    document.getElementById(`${tabName}-tab`).classList.add('active');
    
    // Очищаем поиск при переключении вкладок
    const searchInput = document.getElementById('searchInput');
    if (searchInput) searchInput.value = '';
    
    if (tabName === 'descriptions') {
      loadUtilitiesTable();
    } else {
      loadUtilityFilesTable();
    }
  });
});

document.addEventListener('DOMContentLoaded', () => {
  loadUtilitiesTable();
  loadUtilityFilesTable();
  
  const searchInput = document.getElementById('searchInput');
  const searchBtn = document.getElementById('searchBtn');
  
  if (searchBtn) searchBtn.addEventListener('click', performSearch);
  if (searchInput) {
    searchInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') performSearch();
    });
  }
  
  document.getElementById('importUtilitiesExcelBtn')?.addEventListener('click', importUtilitiesExcel);
  document.getElementById('scanUtilitiesBtn')?.addEventListener('click', scanUtilities);
  document.getElementById('openAddModalBtn')?.addEventListener('click', openAddModal);
  document.getElementById('closeModalBtn')?.addEventListener('click', closeModal);
  document.getElementById('cancelModalBtn')?.addEventListener('click', closeModal);
  document.getElementById('modalBackdrop')?.addEventListener('click', closeModal);
  document.getElementById('editForm')?.addEventListener('submit', saveUtility);
});