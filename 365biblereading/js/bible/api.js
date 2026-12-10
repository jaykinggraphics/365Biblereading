
/* =========================================================
   DAILY WORD — BIBLE API MODULE
   File: js/bible/api.js
   ========================================================= */

import {
  SUPABASE_URL,
  SUPABASE_KEY
} from '../config.js';


/* =========================================================
   BIBLE API REQUEST
   Uses the existing Supabase Bible Edge Function.
   ========================================================= */

export async function bibleRequest(payload) {

  const response = await fetch(
    `${SUPABASE_URL}/functions/v1/bible`,
    {
      method: 'POST',

      headers: {
        'apikey': SUPABASE_KEY,
        'Authorization': `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json'
      },

      body: JSON.stringify(payload)
    }
  );


  let result;

  try {

    result = await response.json();

  } catch (error) {

    throw new Error(
      'The Bible service returned an invalid response.'
    );

  }


  if (!response.ok) {

    throw new Error(
      result.error ||
      result.message ||
      'Unable to retrieve Bible content.'
    );

  }


  return result;

}


/* =========================================================
   EXTRACT ARRAY RESPONSES
   ========================================================= */

export function responseArray(result) {

  if (Array.isArray(result?.data)) {
    return result.data;
  }

  if (Array.isArray(result?.data?.books)) {
    return result.data.books;
  }

  if (Array.isArray(result?.data?.chapters)) {
    return result.data.chapters;
  }

  if (Array.isArray(result?.books)) {
    return result.books;
  }

  return [];

}


/* =========================================================
   EXTRACT OBJECT RESPONSES
   ========================================================= */

export function responseObject(result) {

  return result?.data?.id
    ? result.data
    : result?.data?.chapter ||
      result?.data ||
      result;

}
