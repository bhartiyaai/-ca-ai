import 'dotenv/config';
import express from 'express';
import cron from 'node-cron';
import { sendWhatsAppMessage } from './lib/interakt.js';
import { getUser, createUser, updateUser, addUserTopic, getUserTopics, logMessage } from './lib/supabase.js';
import { handleCAQuery } from './lib/claude.js';
import { runDailyBriefing } from './cron/dailyBriefing.js';

const app = express();
app.use(express.json());

// Available topics
const TOPICS = {
  '1': 'gst',
  '2': 'income_tax',
  '3': 'mca',
  '4': 'sebi',
  '5': 'rbi',
  '6': 'tds',
  '7': 'audit',
  '8': 'budget',
};

// ---- Health check ----
app.get('/', (req, res) => {
  res.json({ status: 'CA AI is running', version: '1.0.0' });
});

// ---- Webhook verification (GET) ----
app.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    console.log('Webhook verified');
    return res.status(200).send(challenge);
  }
  res.sendStatus(403);
});

// ---- Interakt Webhook (POST) — incoming messages ----
app.post('/webhook', async (req, res) => {
  res.sendStatus(200);

  try {
    const body = req.body;
    const phone = body?.data?.customer?.phone_number || body?.data?.message?.from;
    const messageText = body?.data?.message?.text || body?.data?.message?.body || '';

    if (!phone || !messageText) return;

    const cleanPhone = phone.replace(/^\+/, '').replace(/^91/, '');
    console.log(`📩 Message from ${cleanPhone}: ${messageText}`);

    let user = await getUser(cleanPhone);
    if (!user) {
      user = await createUser(cleanPhone);
    }

    await logMessage(user.id, 'inbound', 'text', messageText);

    const text = messageText.trim().toUpperCase();

    // ---- Commands ----
    if (text === 'STOP') {
      await updateUser(cleanPhone, { is_active: false });
      await sendWhatsAppMessage(cleanPhone, '🙏 Your CA AI subscription has been paused. Send HI to resume anytime.');
      return;
    }

    if (text === 'HELP') {
      await sendWhatsAppMessage(cleanPhone,
        `📋 *CA AI — Help*\n\n` +
        `Commands:\n` +
        `• *HI* — Start/Resume\n` +
        `• *TOPICS* — Change your topic preferences\n` +
        `• *PLAN* — View your subscription\n` +
        `• *STOP* — Pause briefings\n` +
        `• *HELP* — This message\n\n` +
        `Or ask any tax/compliance question directly! 🧑‍💼`
      );
      return;
    }

    if (text === 'PLAN') {
      const topics = await getUserTopics(user.id);
      const topicList = topics.map((t) => t.topic_name).join(', ') || 'All topics';
      await sendWhatsAppMessage(cleanPhone,
        `📋 *Your CA AI Plan*\n\n` +
        `👤 Name: ${user.name || 'Not set'}\n` +
        `💼 Profession: ${user.profession || 'Not set'}\n` +
        `📑 Topics: ${topicList}\n` +
        `📱 Plan: ${user.subscription_plan || 'Solo'}\n` +
        `✅ Status: ${user.is_active ? 'Active' : 'Paused'}\n\n` +
        `_Briefing delivered daily at 8:00 AM_`
      );
      return;
    }

    if (text === 'TOPICS') {
      await updateUser(cleanPhone, { onboarding_step: 3 });
      await sendWhatsAppMessage(cleanPhone,
        `📑 *Choose your topics:*\n\n` +
        `1️⃣ GST\n` +
        `2️⃣ Income Tax\n` +
        `3️⃣ MCA / Company Law\n` +
        `4️⃣ SEBI\n` +
        `5️⃣ RBI\n` +
        `6️⃣ TDS\n` +
        `7️⃣ Audit\n` +
        `8️⃣ Budget Updates\n\n` +
        `Reply with numbers (e.g., *1,2,3*) or *ALL* for everything:`
      );
      return;
    }

    // ---- Onboarding ----
    if (user.onboarding_step < 5) {
      await handleOnboarding(user, cleanPhone, messageText);
      return;
    }

    // ---- Active user: free text query → Claude AI ----
    const topics = await getUserTopics(user.id);
    const userContext = {
      profession: user.profession || 'Chartered Accountant',
      topics: topics.map((t) => t.topic_name).join(', ') || 'general',
    };

    const response = await handleCAQuery(messageText, userContext);
    await sendWhatsAppMessage(cleanPhone, response);
    await logMessage(user.id, 'outbound', 'ai_response', response);

  } catch (error) {
    console.error('Webhook error:', error);
  }
});

// ---- Onboarding flow ----
async function handleOnboarding(user, phone, message) {
  const step = user.onboarding_step;
  const text = message.trim();

  switch (step) {
    case 1: {
      // Welcome → Ask for name
      await sendWhatsAppMessage(phone,
        `📋 *Welcome to CA AI!*\n\n` +
        `Your daily compliance intelligence briefing, delivered on WhatsApp every morning at 8 AM.\n\n` +
        `Every day you'll receive:\n` +
        `📊 GST rate changes & notifications\n` +
        `📅 ITR & MCA filing deadlines\n` +
        `📜 SEBI & RBI circular summaries\n` +
        `💡 Tax planning tips\n` +
        `⚠️ Upcoming deadline alerts\n\n` +
        `Let's set you up! 👇\n` +
        `*What is your name?*`
      );
      await updateUser(phone, { onboarding_step: 2 });
      break;
    }

    case 2: {
      // Got name → Ask for profession
      await updateUser(phone, { name: text, onboarding_step: 3 });
      await sendWhatsAppMessage(phone,
        `Welcome ${text}! 🙏\n\n` +
        `*What best describes you?*\n\n` +
        `1️⃣ Chartered Accountant (practicing)\n` +
        `2️⃣ CA (in service/employed)\n` +
        `3️⃣ Tax Consultant\n` +
        `4️⃣ Company Secretary\n` +
        `5️⃣ Finance Professional\n` +
        `6️⃣ CA Student\n\n` +
        `Reply with the number:`
      );
      break;
    }

    case 3: {
      // Got profession → Ask for topics
      const professions = {
        '1': 'CA (Practicing)',
        '2': 'CA (Employed)',
        '3': 'Tax Consultant',
        '4': 'Company Secretary',
        '5': 'Finance Professional',
        '6': 'CA Student',
      };
      const profession = professions[text] || text;
      await updateUser(phone, { profession, onboarding_step: 4 });

      await sendWhatsAppMessage(phone,
        `✅ Profession: ${profession}\n\n` +
        `*Choose your topics:*\n\n` +
        `1️⃣ GST\n` +
        `2️⃣ Income Tax\n` +
        `3️⃣ MCA / Company Law\n` +
        `4️⃣ SEBI\n` +
        `5️⃣ RBI\n` +
        `6️⃣ TDS\n` +
        `7️⃣ Audit\n` +
        `8️⃣ Budget Updates\n\n` +
        `Reply with numbers (e.g., *1,2,3*) or *ALL* for everything:`
      );
      break;
    }

    case 4: {
      // Got topics → Complete onboarding
      const upperText = text.toUpperCase();

      if (upperText === 'ALL') {
        for (const topic of Object.values(TOPICS)) {
          await addUserTopic(user.id, topic);
        }
      } else {
        const numbers = text.replace(/\s/g, '').split(',');
        for (const num of numbers) {
          const topic = TOPICS[num.trim()];
          if (topic) await addUserTopic(user.id, topic);
        }
      }

      await updateUser(phone, { onboarding_step: 5, subscription_plan: 'solo' });
      const topics = await getUserTopics(user.id);
      const topicList = topics.map((t) => t.topic_name).join(', ');

      await sendWhatsAppMessage(phone,
        `🎉 *You're all set!*\n\n` +
        `📋 Your CA AI profile:\n` +
        `👤 Name: ${user.name}\n` +
        `💼 Profession: ${user.profession}\n` +
        `📑 Topics: ${topicList}\n` +
        `📱 Plan: Solo (₹299/month)\n\n` +
        `✅ Your first briefing arrives tomorrow at *8:00 AM*!\n\n` +
        `Ask me anything right now — GST queries, ITR deadlines, section lookups — just type your question! 🧑‍💼\n\n` +
        `Commands: HELP | TOPICS | PLAN | STOP`
      );
      break;
    }
  }
}

// ---- Cron: Daily briefing at 8:00 AM IST ----
cron.schedule('0 8 * * *', () => {
  console.log('⏰ Cron triggered: 8:00 AM IST daily briefing');
  runDailyBriefing();
}, { timezone: 'Asia/Kolkata' });

// ---- Start server ----
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`📋 CA AI server running on port ${PORT}`);
  console.log(`📡 Webhook URL: https://your-railway-url.up.railway.app/webhook`);
});
