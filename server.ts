import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import express from 'express';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const app = express();
app.use(express.json({ limit: '1mb' }));

const PORT = Number(process.env.PORT || 3000);
const DATA_PATH = path.resolve(process.cwd(), 'data/processed/analytics.json');
const SQL_PATH = path.resolve(process.cwd(), 'sql/zippto_12_questions.sql');

// Lazy-load and cache processed dataset JSON
let cachedAnalytics: any = null;
function getAnalytics() {
  if (!cachedAnalytics) {
    const raw = fs.readFileSync(DATA_PATH, 'utf-8');
    cachedAnalytics = JSON.parse(raw);
  }
  return cachedAnalytics;
}

function buildCompactContext(data: any): string {
  const q = data.questions;
  const dq = data.data_quality;
  const ue = data.unit_economics;
  const ex = data.experiment;
  const bn = data.bonus;
  return JSON.stringify({
    definitions: {
      night: '00:00 to 04:00 IST (all other hours are day)',
      since_launch: 'on or after 2026-09-28 00:00 IST (weeks 9-16, 56 nights)',
      full_period: '2026-08-03 to 2026-11-22 (16 weeks, 112 days)',
      cleaned_basis: 'delivered orders only, deduplicated by order_id post-normalization, is_test=False, canonical cities, UTC converted to IST (+05:30), refunds linked via base order_id (-R suffix)',
      net_revenue_formula: '0.22 * (GMV - discount) + delivery_fee',
      contribution_margin_formula: 'net_revenue - rider_cost - packaging(₹7) - night_store_cost(₹2300/store-night across 16 night-enabled stores = ₹2,060,800 total)',
    },
    answers_12: q,
    data_quality_summary: {
      raw_total_rows: dq.raw_total_rows,
      exact_string_duplicates: dq.exact_string_duplicates,
      true_duplicates_by_order_id: dq.true_duplicates_by_order_id,
      dup_cross_system_tz: dq.dup_cross_system_tz,
      dup_diff_city_spelling_only: dq.dup_diff_city_spelling_only,
      raw_utc_rows: dq.raw_utc_rows,
      utc_night_flips_to_night: dq.utc_night_flips_to_night,
      utc_night_flips_to_day: dq.utc_night_flips_to_day,
      raw_dirty_city_rows: dq.raw_dirty_city_rows,
      unique_test_orders: dq.unique_test_orders,
      unique_cancelled_orders: dq.unique_cancelled_orders,
      unique_refund_rows: dq.unique_refund_rows,
      total_refund_gmv: dq.total_refund_gmv,
      cleaned_delivered_orders: dq.cleaned_delivered_orders,
      zero_order_store_nights: dq.zero_order_store_nights,
    },
    unit_economics_waterfalls: {
      night: ue.night_waterfall,
      day: ue.day_waterfall,
      breakeven_orders_per_store_night: ue.breakeven_orders_per_store_night,
      actual_orders_per_store_night: ue.actual_orders_per_store_night,
      night_margin_ex_store_per_order: ue.night_margin_ex_store_per_order,
    },
    hour_bands: ue.hour_band_summary,
    city_matrix: ue.city_matrix,
    experiment_readout: {
      n_free: ex.n_free,
      n_ctrl: ex.n_ctrl,
      srm_chi2: ex.srm_chi2,
      srm_p_value: ex.srm_p_value,
      metrics: ex.metrics,
      novelty_by_week: ex.novelty_by_week,
      by_city: ex.by_city,
    },
    bonus_analysis: {
      daytime_habit: bn.daytime_habit,
      forecast: bn.forecast,
    },
  });
}

// Serve full cleaned analytics payload
app.get('/api/analytics', (_req, res) => {
  try {
    res.json(getAnalytics());
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to load analytics data', details: err?.message });
  }
});

// Download SQL queries file
app.get('/api/sql', (_req, res) => {
  try {
    const sql = fs.readFileSync(SQL_PATH, 'utf-8');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="zippto_12_questions.sql"');
    res.send(sql);
  } catch (err: any) {
    res.status(404).json({ error: 'SQL file not found' });
  }
});

// Download complete project ZIP bundle (code, SQL, Python script, processed JSON, report)
app.get('/api/download-project', (_req, res) => {
  try {
    const zipPath = path.resolve(process.cwd(), 'data/processed/zippto_night_owl_project.zip');
    res.download(zipPath, 'zippto_night_owl_project.zip');
  } catch (err: any) {
    res.status(404).json({ error: 'Project ZIP not found' });
  }
});

// Download formatted Markdown report
app.get('/api/download-report', (_req, res) => {
  try {
    const reportPath = path.resolve(process.cwd(), 'data/processed/REPORT.md');
    res.download(reportPath, 'Zippto_Night_Owl_Report.md');
  } catch (err: any) {
    res.status(404).json({ error: 'Report file not found' });
  }
});

// Server-side Gemini Ask the Data endpoint
app.post('/api/ask', async (req, res) => {
  try {
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const history = Array.isArray(req.body?.history) ? req.body.history.slice(-6) : [];

    if (!question) {
      res.status(400).json({ error: 'Please provide a question.' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const data = getAnalytics();
    const contextJson = buildCompactContext(data);

    const systemInstruction = [
      'You are a senior quantitative data analyst answering questions about the Zippto Night Owl dataset (v1.1).',
      'Always cite exact numbers from the verified dataset JSON below. Never fabricate figures that are not present in the context.',
      'If a question asks for a breakdown not present in the JSON, clearly state that limitation and offer the closest verified figure.',
      'Use crisp executive prose with INR (₹) formatting, percentages to 2 decimal places, and clear statistical nuance (e.g., highlight the W9->W16 novelty decay when discussing the experiment, and highlight the fixed ₹2,300/store-night cost when discussing night losses).',
      'Keep answers concise (3-6 sentences or a tight bullet summary when comparing cities/metrics).',
      '',
      'VERIFIED DATASET CONTEXT:',
      contextJson,
    ].join('\n');

    const transcript = history
      .filter((m: any) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string')
      .map((m: any) => `${m.role === 'user' ? 'User' : 'Analyst'}: ${m.text}`)
      .join('\n\n');

    const promptInput = transcript ? `${transcript}\n\nUser: ${question}` : question;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: promptInput,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const answer = interaction.output_text?.trim();
    if (!answer) {
      res.status(502).json({ error: 'Empty response received from the analyst model.' });
      return;
    }

    res.json({ answer });
  } catch (err: any) {
    console.error('Error in /api/ask:', err?.message || err);
    const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
    res.status(status).json({
      error: err?.message || 'Unable to process question right now. Please try again.',
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Zippto Night Owl server listening on http://localhost:${PORT}`);
  });
}

startServer();
