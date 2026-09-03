// database.js
// НЕ объявляем API_BASE здесь - он берётся из config.js

async function loadAllSSD() {
  try {
    const response = await fetch(`${API_BASE}/ssd`);
    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Ошибка при загрузке данных:', error);
    return [];
  }
}

async function searchSSD(query) {
  try {
    const response = await fetch(`${API_BASE}/ssd/search?q=${encodeURIComponent(query)}`);
    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Ошибка при поиске:', error);
    return [];
  }
}

async function filterSSD(filters) {
  try {
    const params = new URLSearchParams();

    if (filters.manufacturer) params.append('manufacturer', filters.manufacturer);
    if (filters.interface) params.append('interface', filters.interface);
    if (filters.memory_type) params.append('memory_type', filters.memory_type);
    if (filters.memory_manufacturer) params.append('memory_manufacturer', filters.memory_manufacturer);
    if (filters.capacity) params.append('capacity', filters.capacity);
    if (filters.tech_process) params.append('tech_process', filters.tech_process);
    if (filters.min_capacity) params.append('min_capacity', filters.min_capacity);
    if (filters.max_capacity) params.append('max_capacity', filters.max_capacity);
    if (filters.min_layers) params.append('min_layers', filters.min_layers);
    if (filters.max_layers) params.append('max_layers', filters.max_layers);

    const url = `${API_BASE}/ssd/filter?${params.toString()}`;
    console.log('Фильтр-запрос:', url);
    const response = await fetch(url);
    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Ошибка при фильтрации:', error);
    return [];
  }
}