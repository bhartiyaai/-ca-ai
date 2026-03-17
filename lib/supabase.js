import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

export default supabase;

// ---- CA/Professional helpers ----

export async function getUser(phone) {
  const { data } = await supabase
    .from('users')
    .select('*')
    .eq('phone', phone)
    .single();
  return data;
}

export async function createUser(phone) {
  const { data, error } = await supabase
    .from('users')
    .insert({ phone, onboarding_step: 1, is_active: true, language: 'en' })
    .select()
    .single();
  if (error) console.error('Create user error:', error);
  return data;
}

export async function updateUser(phone, updates) {
  const { data, error } = await supabase
    .from('users')
    .update(updates)
    .eq('phone', phone)
    .select()
    .single();
  if (error) console.error('Update user error:', error);
  return data;
}

export async function getUserTopics(userId) {
  const { data } = await supabase
    .from('user_topics')
    .select('*')
    .eq('user_id', userId);
  return data || [];
}

export async function addUserTopic(userId, topicName) {
  const { data, error } = await supabase
    .from('user_topics')
    .insert({ user_id: userId, topic_name: topicName.toLowerCase().trim() })
    .select()
    .single();
  if (error) console.error('Add topic error:', error);
  return data;
}

export async function getActiveSubscribers() {
  const { data } = await supabase
    .from('users')
    .select('*, user_topics(*)')
    .eq('is_active', true)
    .eq('onboarding_step', 5);
  return data || [];
}

export async function logMessage(userId, direction, messageType, content) {
  await supabase.from('messages_log').insert({
    user_id: userId,
    direction,
    message_type: messageType,
    content: content?.substring(0, 2000),
  });
}
