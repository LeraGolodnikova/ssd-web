import express from 'express';
import cors from 'cors';
import pkg from 'pg';
import { execFile } from "child_process";
import path from "path";
import fs from 'fs';

const { Pool } = pkg;

const app = express();
const port = 3001;

app.use(cors());
app.use(express.json());

const pool = new Pool({
  user: 'postgres',
  host: 'db',
  database: 'ssd',
  password: '123',
  port: 5432,
});

/* ==========================
   УНИВЕРСАЛЬНЫЙ SELECT ДЛЯ САЙТА
========================== */
const BASE_SELECT = `
SELECT
  s.id,
  m.name                    AS manufacturer,
  s.series                  AS series,
  s.model                   AS model,
  s.interface               AS interface,
  s.form_factor             AS form_factor,
  s.controller              AS controller,
  s.capacity_gb,
  s.capacity_min_gb,
  s.capacity_max_gb,
  ms.memory_type,
  ms.memory_manufacturer,
  ms.tech_process_nm,
  ms.tech_process_min_nm,
  ms.tech_process_max_nm,
  ms.memory_capacity_gbit
FROM ssds s
LEFT JOIN manufacturers m ON m.id = s.manufacturer_id
LEFT JOIN memory_specs ms ON ms.ssd_id = s.id
`;

/* ==========================
   ПОЛУЧИТЬ ВСЕ SSD
========================== */
app.get('/api/ssd', async (req, res) => {
  try {
    const result = await pool.query(`${BASE_SELECT} ORDER BY s.id`);
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/* ==========================
   ПОИСК
========================== */
app.get('/api/ssd/search', async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q) {
      const result = await pool.query(`${BASE_SELECT} ORDER BY s.id`);
      return res.json(result.rows);
    }

    const like = `%${q}%`;
    const searchQuery = `
      SELECT
        s.id, m.name AS manufacturer, s.series, s.model, s.interface,
        s.form_factor, s.controller, s.capacity_gb, s.capacity_min_gb, s.capacity_max_gb,
        ms.memory_type, ms.memory_manufacturer, ms.tech_process_nm,
        ms.tech_process_min_nm, ms.tech_process_max_nm, ms.memory_capacity_gbit
      FROM ssds s
      LEFT JOIN manufacturers m ON m.id = s.manufacturer_id
      LEFT JOIN memory_specs ms ON ms.ssd_id = s.id
      WHERE m.name ILIKE $1 OR s.series ILIKE $1 OR s.model ILIKE $1 OR s.controller ILIKE $1
      ORDER BY s.id
    `;

    const result = await pool.query(searchQuery, [like]);
    res.json(result.rows || []);
  } catch (error) {
    res.status(500).json([]);
  }
});

app.get('/api/ssd/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const result = await pool.query(`${BASE_SELECT} WHERE s.id = $1`, [id]);
    if (!result.rows.length) return res.status(404).json({ error: 'Not found' });
    res.json(result.rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/* ==========================
   ФИЛЬТРЫ
========================== */
app.get('/api/filters', async (req, res) => {
  try {
    const manufacturers = await pool.query(`SELECT DISTINCT name FROM manufacturers WHERE name IS NOT NULL`);
    const memoryManufacturers = await pool.query(`SELECT DISTINCT memory_manufacturer FROM memory_specs WHERE memory_manufacturer IS NOT NULL`);
    res.json({
      manufacturers: manufacturers.rows.map(r => r.name),
      memoryManufacturers: memoryManufacturers.rows.map(r => r.memory_manufacturer)
    });
  } catch (err) {
    res.status(500).json({ error: 'Ошибка получения фильтров' });
  }
});

/* ==========================
   УДАЛЕНИЕ
========================== */
app.delete('/api/ssd/:id', async (req, res) => {
  const { id } = req.params;
  await pool.query('DELETE FROM ssds WHERE id = $1', [id]);
  res.json({ success: true });
});

/* ==========================
   РЕДАКТИРОВАНИЕ
========================== */
app.put('/api/ssd/:id', async (req, res) => {
  const { id } = req.params;
  const { manufacturer, series, model, interface: iface, form_factor, capacity, controller, memory_type, memory_manufacturer, tech_process, memory_capacity } = req.body;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const manRes = await client.query(`INSERT INTO manufacturers(name) VALUES ($1) ON CONFLICT (name) DO NOTHING RETURNING id`, [manufacturer]);
    let manufacturerId;
    if (manRes.rows.length === 0) {
      const existing = await client.query(`SELECT id FROM manufacturers WHERE name = $1`, [manufacturer]);
      manufacturerId = existing.rows[0].id;
    } else {
      manufacturerId = manRes.rows[0].id;
    }

    const cap = capacity ? Number(capacity) : null;
    await client.query(`
      UPDATE ssds SET manufacturer_id=$1, series=$2, model=$3, interface=$4, form_factor=$5, controller=$6, capacity_gb=$7, capacity_min_gb=$7, capacity_max_gb=$7 WHERE id=$8
    `, [manufacturerId, series, model, iface, form_factor, controller, cap, id]);

    const tp = tech_process ? Number(tech_process) : null;
    const memCap = memory_capacity ? Number(memory_capacity) : null;
    await client.query(`
      UPDATE memory_specs SET memory_type=$1, memory_manufacturer=$2, tech_process_nm=$3, tech_process_min_nm=$3, tech_process_max_nm=$3, memory_capacity_gbit=$4 WHERE ssd_id=$5
    `, [memory_type, memory_manufacturer, tp, memCap, id]);

    await client.query('COMMIT');
    res.json({ success: true });
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: e.message });
  } finally {
    client.release();
  }
});

/* ==========================
   ФИЛЬТРАЦИЯ
========================== */
app.get('/api/ssd/filter', async (req, res) => {
  try {
    const { manufacturer, interface: iface, memory_type, memory_manufacturer, capacity } = req.query;
    const conditions = [];
    const values = [];
    let idx = 1;

    function pushTextCSV(param, column) {
      if (!param) return;
      const arr = String(param).split(',').map(s => s.trim());
      conditions.push(`${column} = ANY($${idx}::text[])`);
      values.push(arr);
      idx++;
    }

    pushTextCSV(manufacturer, 'm.name');
    if (iface) { conditions.push(`s.interface = $${idx}`); values.push(iface); idx++; }
    pushTextCSV(memory_type, 'ms.memory_type');
    pushTextCSV(memory_manufacturer, 'ms.memory_manufacturer');
    
    if (capacity) {
      const arr = String(capacity).split(',').map(n => parseInt(n, 10)).filter(Number.isFinite);
      conditions.push(`s.capacity_gb = ANY($${idx}::int[])`);
      values.push(arr);
      idx++;
    }

    let sql = BASE_SELECT;
    if (conditions.length) sql += ' WHERE ' + conditions.join(' AND ');
    sql += ' ORDER BY s.id';

    const result = await pool.query(sql, values);
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/* ==========================
   ДОБАВЛЕНИЕ SSD
========================== */
app.post('/api/ssd', async (req, res) => {
  const client = await pool.connect();
  try {
    const { manufacturer, series, model, interface: iface, form_factor, capacity, controller, memory_type, memory_manufacturer, tech_process, memory_capacity } = req.body;

    if (!manufacturer || !model) {
      return res.status(400).json({ error: 'manufacturer и model обязательны' });
    }

    await client.query('BEGIN');

    const manRes = await client.query(`INSERT INTO manufacturers(name) VALUES ($1) ON CONFLICT (name) DO NOTHING RETURNING id`, [manufacturer]);
    let manufacturerId;
    if (manRes.rows.length === 0) {
      const existing = await client.query(`SELECT id FROM manufacturers WHERE name = $1`, [manufacturer]);
      manufacturerId = existing.rows[0].id;
    } else {
      manufacturerId = manRes.rows[0].id;
    }

    const cap = capacity ? Number(capacity) : null;
    const ssdRes = await client.query(`
      INSERT INTO ssds (manufacturer_id, series, model, interface, form_factor, controller, capacity_gb, capacity_min_gb, capacity_max_gb)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id
    `, [manufacturerId, series || null, model, iface || null, form_factor || null, controller || null, cap, cap, cap]);

    const ssdId = ssdRes.rows[0].id;
    const tp = tech_process ? Number(tech_process) : null;
    const memCap = memory_capacity ? Number(memory_capacity) : null;

    await client.query(`
      INSERT INTO memory_specs (ssd_id, memory_type, memory_manufacturer, tech_process_nm, tech_process_min_nm, tech_process_max_nm, memory_capacity_gbit)
      VALUES ($1,$2,$3,$4,$5,$6,$7)
    `, [ssdId, memory_type || null, memory_manufacturer || null, tp, tp, tp, memCap]);

    await client.query('COMMIT');
    res.status(201).json({ success: true, id: ssdId });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// ========== FIRMWARE ==========
app.get('/api/firmware', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM firmware_presence ORDER BY manufacturer, series');
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/firmware/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM firmware_presence WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/import/firmware', async (req, res) => {
  const scriptPath = path.join(process.cwd(), 'scripts', 'scan_firmware.py');
  execFile('python3', [scriptPath], (error, stdout, stderr) => {
    if (error) return res.status(500).json({ error: 'Import failed' });
    res.json({ message: 'Import finished' });
  });
});

// ========== UTILITIES ==========
app.get('/api/utilities', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM ssd_utilities ORDER BY manufacturer, utility_name');
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/utilities/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM ssd_utilities WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ========== CONTROLLERS ==========
app.get('/api/controllers', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM controller_datasheets ORDER BY manufacturer');
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
app.delete('/api/utility-files/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM utility_presence WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/controllers/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM controller_datasheets WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ========== UTILITY FILES (presence) ==========
app.get('/api/utility-files', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM utility_presence ORDER BY manufacturer');
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/import/utilities-excel', async (req, res) => {
  const scriptPath = path.join(process.cwd(), 'scripts', 'import_utilities_excel.py');
  execFile('python3', [scriptPath, '/data/excel/utilities.xlsx'], (error, stdout, stderr) => {
    if (error) {
      console.error(stderr);
      return res.status(500).json({ error: 'Import failed' });
    }
    console.log(stdout);
    res.json({ message: 'Import finished' });
  });
});

app.post('/api/scan/utilities', async (req, res) => {
  const scriptPath = path.join(process.cwd(), 'scripts', 'scan_utilities.py');
  execFile('python3', [scriptPath], (error, stdout, stderr) => {
    if (error) {
      console.error(stderr);
      return res.status(500).json({ error: 'Scan failed' });
    }
    console.log(stdout);
    res.json({ message: 'Scan finished' });
  });
});

// ========== AUTOCOMPLETE ==========
app.get('/api/autocomplete/manufacturers', async (req, res) => {
  try {
    const result = await pool.query('SELECT DISTINCT name FROM manufacturers WHERE name IS NOT NULL ORDER BY name');
    res.json(result.rows.map(r => r.name));
  } catch (error) {
    res.json([]);
  }
});

app.get('/api/autocomplete/memory-manufacturers', async (req, res) => {
  try {
    const result = await pool.query(`SELECT DISTINCT memory_manufacturer FROM memory_specs WHERE memory_manufacturer IS NOT NULL AND memory_manufacturer <> '' ORDER BY memory_manufacturer`);
    res.json(result.rows.map(r => r.memory_manufacturer));
  } catch (error) {
    res.json([]);
  }
});

app.get('/api/autocomplete/series', async (req, res) => {
  try {
    const result = await pool.query(`SELECT DISTINCT series FROM ssds WHERE series IS NOT NULL AND series <> '' ORDER BY series`);
    res.json(result.rows.map(r => r.series));
  } catch (error) {
    res.json([]);
  }
});

app.get('/api/autocomplete/models', async (req, res) => {
  try {
    const result = await pool.query('SELECT DISTINCT model FROM ssds WHERE model IS NOT NULL ORDER BY model');
    res.json(result.rows.map(r => r.model));
  } catch (error) {
    res.json([]);
  }
});

app.get('/api/autocomplete/interfaces', async (req, res) => {
  try {
    const result = await pool.query(`SELECT DISTINCT interface FROM ssds WHERE interface IS NOT NULL AND interface <> '' ORDER BY interface`);
    res.json(result.rows.map(r => r.interface));
  } catch (error) {
    res.json([]);
  }
});

app.get('/api/autocomplete/form-factors', async (req, res) => {
  try {
    const result = await pool.query(`SELECT DISTINCT form_factor FROM ssds WHERE form_factor IS NOT NULL AND form_factor <> '' ORDER BY form_factor`);
    res.json(result.rows.map(r => r.form_factor));
  } catch (error) {
    res.json([]);
  }
});

app.get('/api/autocomplete/controllers', async (req, res) => {
  try {
    const result = await pool.query(`SELECT DISTINCT controller FROM ssds WHERE controller IS NOT NULL AND controller <> '' ORDER BY controller`);
    res.json(result.rows.map(r => r.controller));
  } catch (error) {
    res.json([]);
  }
});

// ========== ИМПОРТ ==========
app.post("/api/import", (req, res) => {
  const scriptPath = path.join(process.cwd(), "scripts", "run_excel_import.py");
  execFile("python3", [scriptPath], (error, stdout, stderr) => {
    if (error) {
      console.error(stderr);
      return res.status(500).json({ error: "Import failed", details: stderr });
    }
    res.json({ message: "Import finished successfully" });
  });
});

/* ==========================
   ЭКСПОРТ В EXCEL
========================== */
app.get('/api/export/ssd', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT 
                m.name AS manufacturer,
                s.series,
                s.model,
                s.interface,
                s.form_factor,
                CONCAT(s.capacity_min_gb, ' Gb - ', s.capacity_max_gb, ' Gb') AS capacity,
                s.controller,
                ms.memory_type,
                ms.memory_manufacturer,
                CONCAT(ms.tech_process_min_nm, '-', ms.tech_process_max_nm, ' nm') AS tech_process,
                CONCAT(ms.memory_capacity_gbit, ' Gbit') AS memory_capacity
            FROM ssds s
            LEFT JOIN manufacturers m ON m.id = s.manufacturer_id
            LEFT JOIN memory_specs ms ON ms.ssd_id = s.id
            ORDER BY s.id
        `);
        
        const exportData = result.rows;
        
        if (exportData.length === 0) {
            return res.status(404).json({ error: 'Нет данных для экспорта' });
        }
        
        const tempFilePath = path.join('/tmp', `ssd_export_${Date.now()}.xlsx`);
        const exportScript = path.join(process.cwd(), 'scripts', 'export_to_excel.py');
        
        const pythonProcess = execFile('python3', [exportScript, tempFilePath, 'ssd'], (error, stdout, stderr) => {
            if (error) {
                console.error('Ошибка экспорта:', stderr);
                return res.status(500).json({ error: 'Ошибка создания Excel файла' });
            }
            
            console.log(stdout);
            
            res.download(tempFilePath, 'ssds.xlsx', (err) => {
                fs.unlink(tempFilePath, (unlinkErr) => {
                    if (unlinkErr) console.error('Ошибка удаления временного файла:', unlinkErr);
                });
            });
        });
        
        pythonProcess.stdin.write(JSON.stringify(exportData));
        pythonProcess.stdin.end();
        
    } catch (error) {
        console.error('Ошибка экспорта:', error);
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/export/firmware', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT manufacturer, series, relative_path, scanned_at
            FROM firmware_presence
            ORDER BY manufacturer, series
        `);
        
        const exportData = result.rows;
        
        if (exportData.length === 0) {
            return res.status(404).json({ error: 'Нет данных для экспорта' });
        }
        
        const tempFilePath = path.join('/tmp', `firmware_export_${Date.now()}.xlsx`);
        const exportScript = path.join(process.cwd(), 'scripts', 'export_to_excel.py');
        
        const pythonProcess = execFile('python3', [exportScript, tempFilePath, 'firmware'], (error, stdout, stderr) => {
            if (error) {
                console.error('Ошибка экспорта:', stderr);
                return res.status(500).json({ error: 'Ошибка создания Excel файла' });
            }
            
            console.log(stdout);
            
            res.download(tempFilePath, 'firmware_presence.xlsx', (err) => {
                fs.unlink(tempFilePath, (unlinkErr) => {
                    if (unlinkErr) console.error('Ошибка удаления временного файла:', unlinkErr);
                });
            });
        });
        
        pythonProcess.stdin.write(JSON.stringify(exportData));
        pythonProcess.stdin.end();
        
    } catch (error) {
        console.error('Ошибка экспорта:', error);
        res.status(500).json({ error: error.message });
    }
});

/* ==========================
   СТАРТ СЕРВЕРА
========================== */
app.listen(port, () => {
  console.log(`Server started on port ${port}`);
});