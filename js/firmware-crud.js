let allData = []; // Храним все данные для поиска

async function loadTableData(searchTerm = '') {
  const tbody = document.querySelector('#firmwareTable tbody');
  const loader = document.getElementById('loader');
  const tableInfo = document.getElementById('tableInfo');

  if (!tbody) return;

  loader.classList.remove('hidden');
  tbody.innerHTML = '';

  try {
    let data;
    if (searchTerm) {
      // Поиск на клиенте
      data = allData.filter(item => 
        item.manufacturer?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.series?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.relative_path?.toLowerCase().includes(searchTerm.toLowerCase())
      );
    } else {
      const res = await fetch(`${API_BASE}/firmware`);
      data = await res.json();
      allData = data; // Сохраняем копию
    }

    if (!data.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center">Нет данных</td></tr>';
      tableInfo.textContent = 'Показано 0 записей';
      return;
    }

    data.forEach(item => {
      tbody.innerHTML += `
        <tr>
          <td>${item.id}</td>
          <td>${item.manufacturer || '—'}</td>
          <td>${item.series || '—'}</td>
          <td>${item.relative_path || '—'}</td>
          <td>${item.scanned_at ? new Date(item.scanned_at).toLocaleString() : '—'}</td>
          <td>
            <button class="delete-btn" data-id="${item.id}">🗑</button>
           </td>
         </tr>
      `;
    });

    tableInfo.textContent = `Показано ${data.length} записей`;
  } catch (error) {
    console.error('Ошибка:', error);
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center">Ошибка загрузки</td></tr>';
  } finally {
    loader.classList.add('hidden');
  }
}

// Функция поиска
async function performSearch() {
  const q = document.getElementById('searchInput').value.trim();
  if (!q) {
    await loadTableData();
  } else {
    await loadTableData(q);
  }
}

// Остальной код без изменений...
async function importFirmware() {
  const btn = document.getElementById('importFirmwareBtn');
  btn.disabled = true;
  btn.textContent = 'Импорт...';

  try {
    const res = await fetch(`${API_BASE}/import/firmware`, { method: 'POST' });
    if (!res.ok) throw new Error('Ошибка импорта');
    
    alert('Импорт прошивок завершён');
    await loadTableData();
  } catch (error) {
    console.error(error);
    alert('Ошибка импорта прошивок');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Импорт прошивок';
  }
}

async function deleteItem(id) {
  if (!confirm('Удалить запись?')) return;
  
  try {
    const res = await fetch(`${API_BASE}/firmware/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Ошибка удаления');
    await loadTableData();
  } catch (error) {
    console.error(error);
    alert('Ошибка удаления');
  }
}

async function saveItem(event) {
  event.preventDefault();
  const form = event.target;
  const formData = new FormData(form);
  const payload = Object.fromEntries(formData.entries());
  
  try {
    const res = await fetch(`${API_BASE}/firmware`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    
    if (!res.ok) throw new Error('Ошибка сохранения');
    
    closeModal();
    await loadTableData();
  } catch (error) {
    document.getElementById('formError').textContent = error.message;
  }
}

function openAddModal() {
  document.getElementById('modalTitle').textContent = 'Добавить прошивку';
  document.getElementById('editForm').reset();
  document.getElementById('editModal').classList.add('active');
}

function closeModal() {
  document.getElementById('editModal').classList.remove('active');
  document.getElementById('formError').textContent = '';
}

document.addEventListener('click', async (e) => {
  if (e.target.classList.contains('delete-btn')) {
    deleteItem(e.target.dataset.id);
  }
});

document.addEventListener('DOMContentLoaded', () => {
  loadTableData();
  
  const searchInput = document.getElementById('searchInput');
  const searchBtn = document.getElementById('searchBtn');
  
  if (searchBtn) searchBtn.addEventListener('click', performSearch);
  if (searchInput) {
    searchInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') performSearch();
    });
  }
  
  document.getElementById('importFirmwareBtn')?.addEventListener('click', importFirmware);
  document.getElementById('openAddModalBtn')?.addEventListener('click', openAddModal);
  document.getElementById('closeModalBtn')?.addEventListener('click', closeModal);
  document.getElementById('cancelModalBtn')?.addEventListener('click', closeModal);
  document.getElementById('modalBackdrop')?.addEventListener('click', closeModal);
  document.getElementById('editForm')?.addEventListener('submit', saveItem);

   // Кнопка экспорта прошивок
  const exportFirmwareBtn = document.getElementById('exportFirmwareBtn');
  if (exportFirmwareBtn) {
    exportFirmwareBtn.addEventListener('click', async () => {
      exportFirmwareBtn.disabled = true;
      exportFirmwareBtn.textContent = 'Экспорт...';
      
      try {
        const response = await fetch(`${API_BASE}/export/firmware`);
        if (!response.ok) {
          throw new Error('Ошибка экспорта');
        }
        
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'firmware_presence.xlsx';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        
        alert('Экспорт прошивок завершён');
      } catch (error) {
        console.error('Ошибка:', error);
        alert('Ошибка при экспорте данных');
      } finally {
        exportFirmwareBtn.disabled = false;
        exportFirmwareBtn.textContent = '📥 Экспорт в Excel';
      }
    });
  }

});