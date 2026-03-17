// Interakt WhatsApp API helper for CA AI

const INTERAKT_BASE_URL = 'https://api.interakt.ai/v1/public';

export async function sendWhatsAppMessage(phone, message) {
  const response = await fetch(`${INTERAKT_BASE_URL}/message/`, {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${process.env.INTERAKT_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      countryCode: '+91',
      phoneNumber: phone.replace(/^\+91/, '').replace(/^91/, ''),
      callbackData: 'ca_ai_message',
      type: 'Text',
      data: {
        message: message,
      },
    }),
  });

  const result = await response.json();
  if (!response.ok) {
    console.error('Interakt send failed:', result);
    throw new Error(`Interakt API error: ${result.message || response.statusText}`);
  }
  return result;
}

export async function sendWhatsAppTemplate(phone, templateName, bodyParams = []) {
  const response = await fetch(`${INTERAKT_BASE_URL}/message/`, {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${process.env.INTERAKT_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      countryCode: '+91',
      phoneNumber: phone.replace(/^\+91/, '').replace(/^91/, ''),
      callbackData: 'ca_ai_template',
      type: 'Template',
      template: {
        name: templateName,
        languageCode: 'en',
        bodyValues: bodyParams,
      },
    }),
  });

  const result = await response.json();
  if (!response.ok) {
    console.error('Interakt template send failed:', result);
  }
  return result;
}
