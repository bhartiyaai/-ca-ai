import Anthropic from '@anthropic-ai/sdk';

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export async function generateDailyBriefing(topics) {
  const topicList = topics.length > 0 ? topics.join(', ') : 'GST, Income Tax, MCA, SEBI, RBI';

  const prompt = `You are CA AI — an expert Indian tax and compliance advisor for Chartered Accountants.

Generate a concise daily compliance briefing covering these topics: ${topicList}

Today's briefing should include:
1. **GST Updates** — Any rate changes, new notifications, return filing reminders
2. **Income Tax** — ITR deadlines, TDS updates, assessment notices, new rules
3. **MCA/Company Law** — ROC filing deadlines, compliance updates, new circulars
4. **SEBI/RBI** — Market regulations, banking circulars, forex updates
5. **Tax Planning Tip** — One actionable tip CAs can share with clients
6. **Key Deadlines** — Upcoming filing dates in next 7 days

Format for WhatsApp readability:
- Use emojis for section headers
- Bold important dates and amounts with *asterisks*
- Keep each section 2-3 lines max
- Total under 400 words
- Language: English (professional but simple)
- Start with: 📋 *CA AI — Daily Compliance Briefing*
- End with: _Forward this to your team & clients_`;

  const message = await anthropic.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 1024,
    messages: [{ role: 'user', content: prompt }],
  });

  return message.content[0].text;
}

export async function handleCAQuery(query, userContext) {
  const message = await anthropic.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 512,
    system: `You are CA AI, an expert Indian tax and compliance advisor on WhatsApp.
User is a ${userContext.profession} interested in: ${userContext.topics}.
Reply in English. Keep answers professional but simple.
Cite specific sections/rules when applicable.
Use emojis sparingly. Max 250 words.
Always add disclaimer: _This is AI-generated guidance. Verify with official sources._`,
    messages: [{ role: 'user', content: query }],
  });
  return message.content[0].text;
}

export async function detectTopic(text) {
  const message = await anthropic.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 50,
    messages: [{
      role: 'user',
      content: `Classify this text into one or more tax/compliance topics. Reply with ONLY comma-separated topic codes from this list: gst, income_tax, mca, sebi, rbi, tds, audit, company_law, budget, customs. If unclear, reply "general". Text: "${text}"`,
    }],
  });
  return message.content[0].text.trim().toLowerCase();
}
