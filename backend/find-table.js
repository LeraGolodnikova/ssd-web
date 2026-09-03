import pkg from 'pg';
const { Pool } = pkg;

const pool = new Pool({
  user: 'postgres',
  host: 'db',
  database: 'postgres',
  password: '123',
  port: 5432,
});

async function findTable() {
  try {
    // Ищем таблицу во всех базах данных
    const result = await pool.query(`
      SELECT 
        table_schema,
        table_name,
        table_catalog
      FROM information_schema.tables 
      WHERE table_name LIKE '%ssd%' 
         OR table_name LIKE '%storage%'
         OR table_name LIKE '%ssd_storage%'
    `);
    
    console.log('Найдены таблицы:');
    result.rows.forEach(row => {
      console.log(`- База: ${row.table_catalog}, Схема: ${row.table_schema}, Таблица: ${row.table_name}`);
    });
    
    if (result.rows.length === 0) {
      console.log('Таблицы с SSD не найдены');
      const allTables = await pool.query(`
        SELECT table_schema, table_name 
        FROM information_schema.tables 
        WHERE table_schema NOT IN ('information_schema', 'pg_catalog')
        ORDER BY table_name
      `);
      
      console.log('\nВсе таблицы в базе postgres:');
      allTables.rows.forEach(row => {
        console.log(`- ${row.table_schema}.${row.table_name}`);
      });
    }
    
  } catch (error) {
    console.error('Ошибка:', error);
  } finally {
    await pool.end();
  }
}

findTable();