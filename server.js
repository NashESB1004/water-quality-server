const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

// Supabase Configuration
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

// Middleware
app.use(cors());
app.use(express.json());

// Health check endpoint
app.get('/', (req, res) => {
  res.json({ 
    message: 'Water Quality API Server is running',
    timestamp: new Date().toISOString()
  });
});

// ============ ESP32 ENDPOINTS ============

// POST: ESP32 sends sensor data here
app.post('/api/sensor-data', async (req, res) => {
  try {
    const { turbidity, tds, ph_level, water_level, device_id } = req.body;

    // Validate data
    if (turbidity === undefined || tds === undefined || ph_level === undefined || water_level === undefined) {
      return res.status(400).json({ 
        error: 'Missing required fields: turbidity, tds, ph_level, water_level' 
      });
    }

    // Insert data into Supabase
    const { data, error } = await supabase
      .from('waterflows')
      .insert([
        {
          turbidity: parseFloat(turbidity),
          tds: parseFloat(tds),
          ph_level: parseFloat(ph_level),
          water_level: parseFloat(water_level),
          device_id: device_id || 'esp32-01',
          created_at: new Date().toISOString()
        }
      ]);

    if (error) throw error;

    res.status(201).json({ 
      message: 'Data received and stored successfully',
      data: data 
    });

  } catch (error) {
    console.error('Error storing sensor data:', error);
    res.status(500).json({ error: error.message });
  }
});

// ============ APP ENDPOINTS (for React Native) ============

// GET: Fetch latest sensor data
app.get('/api/latest', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('waterflows')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(1);

    if (error) throw error;

    res.json({ 
      success: true,
      data: data[0] || null 
    });

  } catch (error) {
    console.error('Error fetching latest data:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET: Fetch all sensor data with pagination
app.get('/api/data', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;

    const { data, error, count } = await supabase
      .from('waterflows')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) throw error;

    res.json({ 
      success: true,
      data: data,
      total: count,
      limit: limit,
      offset: offset
    });

  } catch (error) {
    console.error('Error fetching data:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET: Fetch data for a specific date range
app.get('/api/data/range', async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    if (!startDate || !endDate) {
      return res.status(400).json({ 
        error: 'Missing query parameters: startDate and endDate (YYYY-MM-DD format)' 
      });
    }

    const { data, error } = await supabase
      .from('waterflows')
      .select('*')
      .gte('created_at', `${startDate}T00:00:00`)
      .lte('created_at', `${endDate}T23:59:59`)
      .order('created_at', { ascending: false });

    if (error) throw error;

    res.json({ 
      success: true,
      data: data,
      count: data.length
    });

  } catch (error) {
    console.error('Error fetching data by range:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET: Fetch statistics (average, min, max)
app.get('/api/statistics', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('waterflows')
      .select('turbidity, tds, ph_level, water_level');

    if (error) throw error;

    if (!data || data.length === 0) {
      return res.json({ 
        success: true,
        data: {
          count: 0,
          message: 'No data available'
        }
      });
    }

    // Calculate statistics
    const stats = {
      count: data.length,
      turbidity: {
        avg: (data.reduce((sum, d) => sum + d.turbidity, 0) / data.length).toFixed(2),
        min: Math.min(...data.map(d => d.turbidity)).toFixed(2),
        max: Math.max(...data.map(d => d.turbidity)).toFixed(2)
      },
      tds: {
        avg: (data.reduce((sum, d) => sum + d.tds, 0) / data.length).toFixed(2),
        min: Math.min(...data.map(d => d.tds)).toFixed(2),
        max: Math.max(...data.map(d => d.tds)).toFixed(2)
      },
      ph_level: {
        avg: (data.reduce((sum, d) => sum + d.ph_level, 0) / data.length).toFixed(2),
        min: Math.min(...data.map(d => d.ph_level)).toFixed(2),
        max: Math.max(...data.map(d => d.ph_level)).toFixed(2)
      },
      water_level: {
        avg: (data.reduce((sum, d) => sum + d.water_level, 0) / data.length).toFixed(2),
        min: Math.min(...data.map(d => d.water_level)).toFixed(2),
        max: Math.max(...data.map(d => d.water_level)).toFixed(2)
      }
    };

    res.json({ 
      success: true,
      data: stats
    });

  } catch (error) {
    console.error('Error calculating statistics:', error);
    res.status(500).json({ error: error.message });
  }
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// Start server
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
});