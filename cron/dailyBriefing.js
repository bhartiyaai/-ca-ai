// Daily briefing cron job — runs at 8:00 AM IST
import { getActiveSubscribers, logMessage } from '../lib/supabase.js';
import { generateDailyBriefing } from '../lib/claude.js';
import { sendWhatsAppMessage } from '../lib/interakt.js';

export async function runDailyBriefing() {
  console.log('📋 Starting daily CA briefing at', new Date().toISOString());

  try {
    const users = await getActiveSubscribers();
    console.log(`Found ${users.length} active CA subscribers`);

    if (users.length === 0) return;

    // Group users by topic preferences for efficient generation
    const topicGroups = {};
    for (const user of users) {
      const topics = user.user_topics?.map((t) => t.topic_name).sort().join(',') || 'all';
      if (!topicGroups[topics]) {
        topicGroups[topics] = { topics: topics.split(','), users: [] };
      }
      topicGroups[topics].users.push(user);
    }

    for (const group of Object.values(topicGroups)) {
      // Generate one briefing per topic group
      const briefing = await generateDailyBriefing(group.topics);

      for (const user of group.users) {
        try {
          // Personalize greeting
          const greeting = user.name ? `Good morning ${user.name} ji,\n\n` : '';
          const message = greeting + briefing;

          await sendWhatsAppMessage(user.phone, message);
          await logMessage(user.id, 'outbound', 'daily_briefing', briefing);

          console.log(`✅ Sent briefing to ${user.phone}`);

          // Rate limit: 250ms between messages
          await new Promise((resolve) => setTimeout(resolve, 250));
        } catch (err) {
          console.error(`❌ Failed for ${user.phone}:`, err.message);
          await logMessage(user.id, 'outbound', 'briefing_failed', err.message);
        }
      }
    }

    console.log('📋 Daily CA briefing complete');
  } catch (error) {
    console.error('Daily briefing error:', error);
  }
}
