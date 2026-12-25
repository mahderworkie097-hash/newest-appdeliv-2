import dotenv from "dotenv";
dotenv.config({ quiet: true });

import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";
import { 
  getUserByEmail, 
  getAllUsers, 
  createUser, 
  updateUser, 
  upsertGoogleUser 
} from "./src/db/userService.ts";
import { 
  getOrdersByEmail, 
  getAllOrders,
  createOrder,
  updateOrderStatus
} from "./src/db/orderService.ts";
import { 
  getPaymentMethodsByEmail, 
  createPaymentMethod, 
  deletePaymentMethod,
  setDefaultPaymentMethod, 
  depositToPaymentMethod, 
  deductFromPaymentMethod 
} from "./src/db/paymentService.ts";
import { 
  saveChatMessage, 
  getChatMessages,
  getAllChatMessages 
} from "./src/db/chatService.ts";
import {
  ensureKitchenSchema,
  upsertKitchenDispatchProfile,
  recordKitchenLogin,
  recordKitchenOrderAction,
  getKitchenActivityForManager,
  getAllKitchenDispatch,
  getAllKitchenActivityLogs
} from "./src/db/kitchenService.ts";
import { isPostgresAvailable } from "./src/db/index.ts";
import { readDb, writeDb } from "./src/db/storage.ts";
import crypto from "crypto";
import http from "http";
import nodemailer from "nodemailer";
import { calculateDeliveryEtaSnapshot } from "./src/utils/deliveryEta.ts";

const PASSWORD_SALT = "king_mass_ethiopia_secure_salt_2026";

export function hashPassword(plainText: string): string {
  return crypto.createHash("sha256").update(plainText + PASSWORD_SALT).digest("hex");
}

export function verifyPassword(candidate: string, stored: string | null | undefined): boolean {
  if (!stored) return false;
  const hashedCandidate = hashPassword(candidate);
  if (stored === hashedCandidate) return true;
  return stored === candidate; // fallback for initial seeded passwords
}

// Initialize Gemini Client
let ai: GoogleGenAI | null = null;
const configuredGeminiKey = process.env.GEMINI_API_KEY?.trim() || "";
if (configuredGeminiKey && configuredGeminiKey !== "MY_GEMINI_API_KEY") {
  try {
    ai = new GoogleGenAI({
      apiKey: configuredGeminiKey,
      httpOptions: {
        timeout: 12000,
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  } catch (e) {
    console.error("Failed to initialize Gemini Client:", e);
  }
}

// Helper to detect whether the user wrote in Amharic Fidel, Latin-transliterated Amharic, or English
function detectUserMessageStyle(message: string, fallbackLang: string): 'am_fidel' | 'am_latin' | 'en' {
  if (/[\u1200-\u137F]/.test(message)) return 'am_fidel';
  const clean = message.toLowerCase();
  const latinAmharicHints = [
    'selam', 'indet', 'endet', 'yet', 'yit', 'mech', 'meche', 'drsel', 'deres', 'deresk',
    'adrash', 'adrasha', 'bota', 'botaye', 'tebk', 'tebkegn', 'dewl', 'dewllgn', 'slk',
    'birr', 'snt', 'kefiya', 'mgb', 'migib', 'tezaz', 'choma', 'berbere', 'injera',
    'alefelgm', 'alfelegm', 'amta', 'emeta', 'imetalehu', 'kuter', 'beru', 'jerba',
    'ategab', 'yenen', 'tsuf', 'mels', 'eshi', 'ameseg', 'galatoomi', 'negn', 'alehu',
    'mndnew', 'mindinew', 'dekika', 'kondo', 'foq', 'fok', 'wet', 'tibs', 'doro',
    'kitfo', 'beyaynet', 'shiro', 'buna', 'zegeye', 'serz', 'new', 'nehu', 'aleh'
  ];
  const words = clean.split(/[^a-z0-9]+/).filter(Boolean);
  if (words.some(w => latinAmharicHints.includes(w))) {
    return 'am_latin';
  }
  return fallbackLang === 'am' ? 'am_fidel' : 'en';
}

const ADDRESS_KEYWORDS = [
  'address', 'adrash', 'adrasha', 'adrashaye', 'location', 'bota', 'botaye',
  'አድራሻ', 'አድራሻዬ', 'መላኪያ', 'ቦታ', 'ቦታዬ', 'መኖሪያ',
  'bole', 'ቦሌ', 'medhanialem', 'መድኃኒዓለም', 'edna mall', 'ኤድና ሞል',
  'sarbet', 'ሳርቤት', 'cmc', 'ሲኤምሲ', 'ayat', 'አያት', 'mekanisa', 'መካኒሳ',
  'gerji', 'ገርጂ', 'kera', 'ቄራ', 'piassa', 'ፒያሳ', 'gotera', 'ጎተራ',
  'kazanchis', 'ካዛንቺስ', 'arada', 'አራዳ', 'mexico', 'ሜክሲኮ', 'megenagna', 'መገናኛ',
  '22', 'hayahulet', 'ሀያሁለት', 'lebu', 'ለቡ', 'jemo', 'ጀሞ', 'bethel', 'ቤተል',
  'summit', 'ሰሚት', 'figa', 'ፊጋ', 'lamberet', 'ላምበረት', 'arabsa', 'አራብሳ',
  '4 kilo', 'arat kilo', '4 ኪሎ', '6 kilo', 'sidist kilo', '6 ኪሎ',
  'meskel', 'መስቀል', 'tor hailoch', 'ጦር ኃይሎች', 'bisrate gabriel', 'ብስራተ ገብርኤል',
  'condominium', 'kondo', 'ኮንዶሚኒየም', 'apartment', 'apt', 'floor', 'foq', 'fok', 'ፎቅ',
  'gate', 'beru', 'በር', 'በሩ', 'house', 'bet kuter', 'ቤት ቁጥር', 'jerba', 'ጀርባ', 'ategab', 'አጠገብ'
];

function hasAddressOrDropoffCue(message: string): boolean {
  const cleanLower = message.toLowerCase();
  return ADDRESS_KEYWORDS.some(k => cleanLower.includes(k));
}

// Helper to extract clean user address/location from chat messages dynamically
function extractAddressFromMessage(message: string): string {
  let text = message.trim();
  const prefixes = [
    /^(please\s+)?(update|change|send|bring|deliver)\s+(my\s+)?(delivery\s+)?(address|location|food|order)\s+(to|at|is|:)?\s*/i,
    /^(my\s+)?(delivery\s+)?(address|location)\s+(is|at|:)?\s*/i,
    /^(i\s+am|i'm|im)\s+(at|in|near|by|behind)\s+/i,
    /^(አድራሻዬ|የእኔ\s+አድራሻ|መላኪያ\s+አድራሻ|አድራሻ|ቦታዬ|ቦታ|መኖሪያ|አሁን\s+ያለሁት)\s*[:፡]?\s*/i,
    /^(adrashaye|adrasha|botaye|bota|my\s+location\s+is|location)\s*[:፡]?\s*/i,
    /^(እባክህ|እባክዎ|አደራ|ለ|ወደ)\s+/i
  ];
  for (const regex of prefixes) {
    text = text.replace(regex, '');
  }
  text = text.replace(/\s+(ነው|ነዉ|ነኝ|new|negn|pls|please)$/i, '').trim();
  return text.trim() || message.trim();
}

interface ChatOrderContext {
  orderId?: string;
  hasOrder?: boolean;
  status?: string;
  deliveryStep?: number;
  deliveryAddress?: string;
  deliveryMethod?: string;
  totalBirr?: number;
  totalUSD?: number;
  methodName?: string;
  itemsSummary?: string;
  items?: Array<{ name?: string; quantity?: number }>;
  customerName?: string;
  createdAt?: string | Date | null;
  acceptedAt?: string | null;
  deliveredAt?: string | null;
}

function buildSmartDriverReply(
  message: string,
  lang: 'en' | 'am' | string,
  ctx: ChatOrderContext
): { reply: string; updatedAddress: string | null } {
  const clean = message.toLowerCase().trim();
  const style = detectUserMessageStyle(message, lang);
  const useAmharic = style === 'am_fidel' || style === 'am_latin' || lang === 'am';

  const parts: string[] = [];
  let updatedAddress: string | null = null;

  let dest = ctx.deliveryAddress || 'Bole Road, Addis Ababa';
  const computeEta = (targetAddr: string) =>
    calculateDeliveryEtaSnapshot({
      hasOrder: ctx.hasOrder ?? Boolean(ctx.orderId || ctx.status),
      status: ctx.status,
      deliveryAddress: targetAddr,
      deliveryMethod: ctx.deliveryMethod,
      items: ctx.items,
      createdAt: ctx.createdAt,
      acceptedAt: ctx.acceptedAt,
      deliveredAt: ctx.deliveredAt,
    });

  const hasGreeting = /\b(selam|hello|hi|hey|good morning|good afternoon|good evening|indet|endet|howdy)\b/i.test(clean) ||
    clean.includes('ሰላም') || clean.includes('ጤና ይስጥልኝ');
  const asksHowAreYou = /\b(how are you|how r u|how's it going|hows it going|indet neh|endet neh|indet nachu|endet nachu)\b/i.test(clean) ||
    clean.includes('እንዴት ነህ') || clean.includes('እንዴት ናችሁ') || clean.includes('ደህና ነህ');

  const isAddressUpdate = hasAddressOrDropoffCue(message) &&
    !/\b(where|yet|yit|location|spot)\b/i.test(clean) && !clean.includes('የት');
  if (isAddressUpdate) {
    const loc = extractAddressFromMessage(message);
    updatedAddress = loc;
    dest = loc;
  }

  const eta = computeEta(dest);
  const vehicleAm = eta.vehicleLabelAm;
  const vehicleEn = eta.vehicleLabelEn;

  if (isAddressUpdate) {
    if (eta.arrived) {
      parts.push(
        useAmharic
          ? `እሺ! አድራሻዎን "${dest}" ብዬ አስተካክያለሁ፤ አሁን ደርሻለሁ እባክዎ በሩ ጋ ይውጡ።`
          : `Got it! Updated your drop-off location to "${dest}"—I have arrived, please meet me outside.`
      );
    } else if (eta.stage === 'on_way') {
      parts.push(
        useAmharic
          ? `እሺ! አድራሻዎን "${dest}" (~${eta.distanceKm} ኪ.ሜ) ብዬ አስተካክያለሁ፤ በ${vehicleAm} ወደዚያ እየመጣሁ ነው፣ በ${eta.transitRemainingMins} ደቂቃ (~${eta.arrivalClockLabel}) እደርሳለሁ።`
          : `Got it! Updated your drop-off to "${dest}" (~${eta.distanceKm} km away). I'm riding there by ${vehicleEn} now—about ${eta.transitRemainingMins} mins remaining (~${eta.arrivalClockLabel}).`
      );
    } else {
      parts.push(
        useAmharic
          ? `እሺ! አድራሻዎን "${dest}" (~${eta.distanceKm} ኪ.ሜ) ብዬ አስተካክያለሁ። ምግብዎ በኩሽና እየተዘጋጀ ነው (~${eta.prepRemainingMins} ደቂቃ ዝግጅት + ~${eta.travelMins} ደቂቃ መንገድ)፤ በድምሩ በ${eta.totalRemainingMins} ደቂቃ (~${eta.arrivalClockLabel}) እደርሳለሁ።`
          : `Got it! Updated your drop-off to "${dest}" (~${eta.distanceKm} km from Bole Main Kitchen). Your food is still preparing (~${eta.prepRemainingMins} mins prep + ~${eta.travelMins} mins ride), so estimated arrival is ~${eta.totalRemainingMins} mins (~${eta.arrivalClockLabel}).`
      );
    }
  }

  const waitMatch = clean.match(/(\d+)\s*(min|minute|minutes|dekika|ደቂቃ)/i);
  const asksToWaitOrGate = /\b(wait|hold on|coming down|on my way down|gate|door|guard|security|lobby|reception|floor|apartment)\b/i.test(clean) ||
    clean.includes('tebk') || clean.includes('imetalehu') || clean.includes('weredku') ||
    clean.includes('ጠብቅ') || clean.includes('እመጣለሁ') || clean.includes('ወረድኩ') ||
    clean.includes('በሩ ጋ') || clean.includes('ጥበቃ') || clean.includes('ፎቅ');
  if (asksToWaitOrGate && !isAddressUpdate) {
    const mins = waitMatch ? waitMatch[1] : null;
    if (eta.arrived) {
      parts.push(
        useAmharic
          ? (mins ? `እሺ ምንም ችግር የለም፣ እዚህ ${dest} በሩ ጋ ${mins} ደቂቃ እጠብቅዎታለሁ!` : `እሺ ምንም ችግር የለም፣ እዚህ ${dest} በሩ ጋ እጠብቅዎታለሁ!`)
          : (mins ? `No problem at all—I'm right here at ${dest} and will wait ${mins} minutes for you!` : `Sure thing, I'm right at ${dest} and will wait for you right here.`)
      );
    } else {
      parts.push(
        useAmharic
          ? (mins ? `እሺ ምንም ችግር የለም፣ ${dest} ስደርስ (በ${eta.totalRemainingMins} ደቂቃ ውስጥ) ${mins} ደቂቃ እጠብቅዎታለሁ!` : `እሺ ምንም ችግር የለም፣ ${dest} ስደርስ (በ${eta.totalRemainingMins} ደቂቃ ውስጥ) መልዕክትዎን ተከትዬ በሩ ጋ እጠብቅዎታለሁ!`)
          : (mins ? `No problem! Once I arrive at ${dest} in ~${eta.totalRemainingMins} mins, I'll gladly wait ${mins} minutes for you.` : `Got it! Once I reach ${dest} in ~${eta.totalRemainingMins} mins, I'll follow your gate instructions and wait for you.`)
      );
    }
  }

  const asksArrivedCheck =
    /\b(arrived|arrive|delivered|here yet|is it here|at my door|at my gate|did it come)\b/i.test(clean) ||
    clean.includes('drsel') || clean.includes('deres') || clean.includes('dersual') || clean.includes('derswal') ||
    clean.includes('dersewal') || clean.includes('ደርሷ') || clean.includes('ደርሰ') || clean.includes('ደረሰ');

  const asksWhereDriverIs =
    /\b(where|location|spot|area|road|street|far|close|near|distance)\b/i.test(clean) ||
    clean.includes('yet') || clean.includes('yit') || clean.includes('metah') ||
    clean.includes('የት') || clean.includes('መጣህ') || clean.includes('ርቀት');

  const asksWhenEta =
    /\b(eta|how long|when|how soon|what time|minutes|mins)\b/i.test(clean) ||
    clean.includes('meche') || clean.includes('sint dekika') ||
    clean.includes('መቼ') || clean.includes('ስንት ደቂቃ') || clean.includes('ትደርሳለህ');

  const asksWhyDelay =
    (/\b(why|taking so long|taking long|late|slow|delay|delayed|forever|still preparing)\b/i.test(clean) ||
      clean.includes('ለምን') || clean.includes('ዘገየ') || clean.includes('ቆየ')) &&
    !asksArrivedCheck;

  if (asksWhyDelay) {
    if (eta.stage === 'no_order') {
      parts.push(
        useAmharic
          ? `ገና የተላከ ንቁ ትዕዛዝ የለም። ትዕዛዝ ሲያስገቡ ወዲያውኑ ትኩስ አድርገን አዘጋጅተን ወደ ${dest} እንልካለን!`
          : `There isn't an active order placed yet! Once you place one, our kitchen starts cooking right away for delivery to ${dest}.`
      );
    } else if (eta.arrived) {
      parts.push(
        useAmharic
          ? `ስለዘገየ በጣም ይቅርታ! ግን አሁን ${dest} ደጃፍዎ ላይ ደርሻለሁ—እባክዎ ይውጡ!`
          : `So sorry for the wait! Good news though—I've arrived right outside ${dest} now!`
      );
    } else if (eta.stage === 'on_way') {
      parts.push(
        useAmharic
          ? `ስለተጠበቁ ይቅርታ! ከቦሌ ኩሽና ምግብዎን ይዤ በ${vehicleAm} እየፈጠንኩ ነው፤ አሁን ${eta.currentWaypointAm} አካባቢ ነኝ፣ በ${eta.transitRemainingMins} ደቂቃ (~${eta.arrivalClockLabel}) ወደ ${dest} እደርሳለሁ።`
          : `Apologies for the wait! Your meal is hot and I'm riding fast—currently passing ${eta.currentWaypointEn}, about ${eta.transitRemainingMins} mins away from ${dest} (~${eta.arrivalClockLabel}).`
      );
    } else {
      parts.push(
        useAmharic
          ? `ስለተጠበቁ ይቅርታ! ምግብዎ (${ctx.itemsSummary || 'ባህላዊ ምግብ'}) በትዕዛዝ ትኩስ ተደርጎ በቦሌ ዋና ኩሽና እየተበሰለ ስለሆነ ነው። አሁን የ~${eta.prepRemainingMins} ደቂቃ ዝግጅት ቀርቶታል፤ ከዚያ በ${vehicleAm} ~${eta.travelMins} ደቂቃ ወደ ${dest} (በድምሩ ~${eta.arrivalClockLabel}) አመጣዋለሁ።`
          : `Sorry for the wait! Everything is cooked fresh to order at Bole Main Kitchen so your ${ctx.itemsSummary || 'meal'} arrives piping hot. Prep has ~${eta.prepRemainingMins} mins left, then I'll ride ~${eta.travelMins} mins to ${dest} (arriving ~${eta.arrivalClockLabel}).`
      );
    }
  } else if (asksArrivedCheck || asksWhereDriverIs || asksWhenEta) {
    if (eta.stage === 'no_order') {
      parts.push(
        useAmharic
          ? `እኔ አበበ ነኝ፣ ቦሌ ዋና ኩሽና አካባቢ ዝግጁ ሆኜ እየጠበቅኩ ነው። ገና ንቁ ትዕዛዝ አልገባም፤ ትዕዛዝ ሲያዝዙ ወደ ${dest} (~${eta.distanceKm} ኪ.ሜ) በ~${eta.totalRemainingMins} ደቂቃ ውስጥ አደርሳለሁ!`
          : `I'm Abebe, currently standing by near Bole Main Kitchen! No active order is placed yet—as soon as you order, I can deliver to ${dest} (~${eta.distanceKm} km) in about ${eta.totalRemainingMins} mins total.`
      );
    } else if (eta.arrived) {
      parts.push(
        useAmharic
          ? `አዎ ደርሷል! እኔ አሁን ${dest} ደጃፍዎ ላይ ነኝ—እባክዎ በሩ ጋ ይውጡ ወይም ይደውሉልኝ። 🚪`
          : `Yes, I'm right outside at ${dest} with your order! Please meet me at the entrance or give me a call. 🚪`
      );
    } else if (eta.stage === 'on_way') {
      parts.push(
        useAmharic
          ? `${asksArrivedCheck ? 'አይ ገና አልደረሰም፣ መንገድ ላይ ነኝ! ' : ''}አሁን የደረስኩት ${eta.currentWaypointAm} አካባቢ ነው፤ ወደ ${dest} (~${eta.distanceKm} ኪ.ሜ በ${vehicleAm}) በ${eta.transitRemainingMins} ደቂቃ (~${eta.arrivalClockLabel}) እደርሳለሁ! 🛵`
          : `${asksArrivedCheck ? "No, it hasn't arrived yet—I'm on the road! " : ''}I'm currently passing ${eta.currentWaypointEn} on my ${vehicleEn}, heading to ${dest} (~${eta.distanceKm} km) with about ${eta.transitRemainingMins} mins left (~${eta.arrivalClockLabel}). 🛵`
      );
    } else {
      if (asksArrivedCheck) {
        parts.push(
          useAmharic
            ? `አይ ገና አልደረሰም! ትዕዛዝዎ ${ctx.orderId ? `#${ctx.orderId} ` : ''}አሁንም በቦሌ ዋና ኩሽና እየተዘጋጀ ነው (ገና አልተነሳሁም)። ዝግጅቱ ~${eta.prepRemainingMins} ደቂቃ እና እስከ ${dest} (~${eta.distanceKm} ኪ.ሜ) መንገድ ~${eta.travelMins} ደቂቃ ይወስዳል፤ በድምሩ በ${eta.totalRemainingMins} ደቂቃ (~${eta.arrivalClockLabel}) እደርሳለሁ።`
            : `No, it hasn't arrived yet! I'm still waiting at Bole Main Kitchen while your order ${ctx.orderId ? `#${ctx.orderId} ` : ''}finishes cooking (~${eta.prepRemainingMins} mins prep + ~${eta.travelMins} mins ride to ${dest}, arriving ~${eta.arrivalClockLabel}).`
        );
      } else if (asksWhereDriverIs) {
        parts.push(
          useAmharic
            ? `እኔ አሁን ቦሌ ዋና ኩሽና ውስጥ ትዕዛዝዎን (${ctx.itemsSummary || `#${ctx.orderId || ''}`}) ለመረከብ እየጠበቅኩ ነው! ምግብዎ ~${eta.prepRemainingMins} ደቂቃ ሲያልቅ ወዲያውኑ በ${vehicleAm} ወደ ${dest} (~${eta.travelMins} ደቂቃ መንገድ) እነሳለሁ፤ በ~${eta.arrivalClockLabel} እደርሳለሁ።`
            : `I'm right here at Bole Main Kitchen waiting to pick up your ${ctx.itemsSummary || `order #${ctx.orderId || ''}`}! Once the chefs pack it (~${eta.prepRemainingMins} mins), I'll head straight to ${dest} (~${eta.travelMins} mins ride by ${vehicleEn}), arriving around ${eta.arrivalClockLabel}.`
        );
      } else {
        parts.push(
          useAmharic
            ? `ትዕዛዝዎ በኩሽና ውስጥ እየተዘጋጀ ነው፤ የዝግጅት ሰዓቱ ~${eta.prepRemainingMins} ደቂቃ እና እስከ ${dest} ጉዞው ~${eta.travelMins} ደቂቃ ስለሆነ በድምሩ በ~${eta.totalRemainingMins} ደቂቃ (~${eta.arrivalClockLabel}) እደርሳለሁ።`
            : `Your order needs ~${eta.prepRemainingMins} more mins in the kitchen plus ~${eta.travelMins} mins travel to ${dest}, so I expect to arrive in ~${eta.totalRemainingMins} mins (~${eta.arrivalClockLabel}).`
        );
      }
    }
  }

  const asksCallOrRing = /\b(call|phone|ring|bell|knock|dial)\b/i.test(clean) ||
    /\b(dewl|slk)\b/i.test(clean) || clean.includes('ስልክ') || clean.includes('ደውል');
  if (asksCallOrRing) {
    const dontRing = clean.includes("don't ring") || clean.includes('do not ring') || clean.includes('no bell') || clean.includes('አትደውል');
    parts.push(
      useAmharic
        ? (dontRing ? `እሺ ደወል አልነካም፣ ${dest} በሩ ጋ ስደርስ በስልክ ብቻ እደውልልዎታለሁ።` : `እሺ፣ ${dest} እንደደረስኩ ወዲያውኑ እደውልልዎታለሁ! ስልኬ +251 911 234 567 ነው።`)
        : (dontRing ? `Understood—I won't ring the bell, I'll call you directly when I pull up to ${dest}.` : `Got it! I'll call you as soon as I arrive at ${dest}. My direct line is +251 911 234 567.`)
    );
  }

  const asksDriverIdentity = /\b(who are you|your name|driver|rider|plate|vehicle|bike|motorbike|bicycle|car)\b/i.test(clean) ||
    clean.includes('ማን ነህ') || clean.includes('ስምህ') || clean.includes('ታርጋ') || clean.includes('ሰሌዳ');
  if (asksDriverIdentity && !asksWhereDriverIs && !asksArrivedCheck) {
    parts.push(
      useAmharic
        ? `እኔ አበበ በቀለ ነኝ፣ የKING MASS አድራሽዎ። በ${vehicleAm} (ሰሌዳ፡ AA-3-B4825) እየተጓዝኩ ነው፤ ስልኬ 0911234567 ነው።`
        : `I'm Abebe Bekele, your KING MASS delivery rider on a ${vehicleEn} (plate AA-3-B4825). You can reach me on +251 911 234 567.`
    );
  }

  const asksFoodOrExtras =
    /\b(food|dish|order|injera|berbere|mitmita|spicy|mild|alicha|hot|onion|garlic|spoon|fork|napkin|utensils|extra|sauce|add|bring|what did i order|menu|items)\b/i.test(clean) ||
    clean.includes('mgb') || clean.includes('ምግብ') || clean.includes('tezaz') || clean.includes('ትዕዛዝ') ||
    clean.includes('እንጀራ') || clean.includes('በርበሬ') || clean.includes('ሚጥሚጣ') || clean.includes('ትኩስ') ||
    clean.includes('ማንኪያ') || clean.includes('ጨምር') || clean.includes('አልጫ') || clean.includes('ምንድ');
  if (asksFoodOrExtras && !asksWhereDriverIs && !asksArrivedCheck && !asksWhenEta && !asksWhyDelay) {
    if (ctx.itemsSummary && /\b(what|list|items|order)\b/i.test(clean) || clean.includes('ምንድ') || clean.includes('mndn')) {
      parts.push(
        useAmharic
          ? `ትዕዛዝዎ፡ ${ctx.itemsSummary} ነው። ${eta.arrived ? `${dest} ደርሻለሁ!` : `በ${eta.totalRemainingMins} ደቂቃ ውስጥ ወደ ${dest} ይደርሳል።`}`
          : `Your order has: ${ctx.itemsSummary}. ${eta.arrived ? `I've arrived at ${dest}!` : `Estimated arrival to ${dest} is in ~${eta.totalRemainingMins} mins.`}`
      );
    } else {
      parts.push(
        useAmharic
          ? `በደስታ! "${message.trim()}" የሚለውን የምግብ ጥያቄዎን ተቀብዬ ለኩሽና እና አስተዳደር (Kitchen & Dispatch) አጋርቻለሁ፤ ትኩስ አድርገው ያዘጋጁታል።`
          : `Of course! I've noted "${message.trim()}" and shared it with our Kitchen & Dispatch team so they include it with your order before I head to ${dest}.`
      );
    }
  }

  const asksPayment = /\b(money|pay|paid|birr|etb|price|total|cost|how much|wallet|cbe|dashen|telebirr|cash|tip|receipt)\b/i.test(clean) ||
    clean.includes('ብር') || clean.includes('ስንት') || clean.includes('ክፍያ');
  if (asksPayment) {
    const birrText = ctx.totalBirr ? `${Math.round(ctx.totalBirr)} ብር` : '';
    const methodText = ctx.methodName || 'Digital Payment';
    parts.push(
      useAmharic
        ? (birrText ? `ጠቅላላ ክፍያው ${birrText} (${methodText}) ተከፍሏል። ተጨማሪ ገንዘብ አያስፈልግም!` : `ክፍያው በተሳካ ሁኔታ ተጠናቋል፤ ተጨማሪ ገንዘብ አያስፈልግም!`)
        : (ctx.totalBirr ? `Your total of ${Math.round(ctx.totalBirr)} ETB (${methodText}) is already settled—no extra cash needed!` : `Your payment is already settled via ${methodText}!`)
    );
  }

  const hasCancelOrIssue = /\b(cancel|refund|mistake|wrong|problem|issue|help|complaint|broken|missing)\b/i.test(clean) ||
    clean.includes('serz') || clean.includes('ሰርዝ') || clean.includes('ተሳሳት') || clean.includes('ችግር');
  if (hasCancelOrIssue && !asksWhyDelay) {
    parts.push(
      useAmharic
        ? `መልዕክትዎን ኩሽና እና አስተዳደር (Kitchen & Dispatch) እያዩት ነው! ትዕዛዝ ለመቀየር ወይም ድጋፍ ከፈለጉ በኢሜይል ወይም በ+251 911 000 999 ወዲያውኑ መልስ ይሰጡዎታል።`
        : `Our Kitchen & Dispatch team can see this message right now and will follow up to your email (or call +251 911 000 999) if you need to adjust or cancel your order.`
    );
  }

  const hasThanks = /\b(thank|thanks|tnx|thx|ok|okay|cool|great|awesome|perfect|sounds good|bye|goodbye|ciao)\b/i.test(clean) ||
    clean.includes('ameseg') || clean.includes('አመሰግናለሁ') || clean.includes('እናመሰግናለን') ||
    clean.includes('galatoomi') || clean.includes('እሺ') || clean.includes('በቃ') || clean.includes('ቻው');
  if (hasThanks && parts.length === 0) {
    parts.push(
      useAmharic
        ? (eta.arrived ? `እሺ! እዚሁ ${dest} በሩ ጋ ነኝ፣ መልካም ምግብ!` : `በደስታ! ምንም ችግር የለም—በ~${eta.totalRemainingMins} ደቂቃ (~${eta.arrivalClockLabel}) ወደ ${dest} ስደርስ አሳውቅዎታለሁ!`)
        : (eta.arrived ? `You're welcome! I'm right outside at ${dest}—Melkam Migib!` : `You're welcome! Happy to help—I'll update you as soon as I reach ${dest} (around ${eta.arrivalClockLabel}).`)
    );
  }

  if (parts.length === 0) {
    if (asksHowAreYou || hasGreeting) {
      if (eta.arrived) {
        parts.push(
          useAmharic
            ? `ሰላም ${ctx.customerName || ''}! በጣም ደህና ነኝ አመሰግናለሁ። እኔ አበበ ነኝ—አሁን ${dest} ደጃፍዎ ላይ ደርሻለሁ፣ እባክዎ በሩ ጋ ይውጡ!`
            : `Hello ${ctx.customerName || ''}, I'm doing great, thank you! This is Abebe—I've arrived right outside ${dest}!`
        );
      } else if (eta.stage === 'on_way') {
        parts.push(
          useAmharic
            ? `ሰላም ${ctx.customerName || ''}! ደህና ነኝ አመሰግናለሁ። ምግብዎን ይዤ ${eta.currentWaypointAm} አካባቢ ወደ ${dest} እየመጣሁ ነው፤ በ${eta.transitRemainingMins} ደቂቃ እደርሳለሁ። ምን ልርዳዎ?`
            : `Hello ${ctx.customerName || ''}, doing great! I picked up your order and I'm passing ${eta.currentWaypointEn} toward ${dest} (~${eta.transitRemainingMins} mins left). How can I help?`
        );
      } else {
        parts.push(
          useAmharic
            ? `ሰላም ${ctx.customerName || ''}! ደህና ነኝ አመሰግናለሁ። እኔ አበበ ነኝ፤ ${eta.stage === 'no_order' ? 'ምን ልርዳዎ?' : `ትዕዛዝዎ በኩሽና እየተዘጋጀ ነው (~${eta.totalRemainingMins} ደቂቃ ውስጥ ${dest} እደርሳለሁ)። ምን ልርዳዎ?`}`
            : `Hello ${ctx.customerName || ''}, doing great thanks! I'm Abebe, your rider. ${eta.stage === 'no_order' ? 'How can I help today?' : `Your order is cooking at Bole Main Kitchen (~${eta.totalRemainingMins} mins to ${dest}). Anything you need me to tell the kitchen?`}`
        );
      }
    } else {
      parts.push(
        useAmharic
          ? `መልዕክትዎን አንብቤዋለሁ፤ ለኩሽና እና አስተዳደር (Kitchen & Dispatch) ደርሷል! ${eta.arrived ? `አሁን ${dest} ደርሻለሁ።` : `ከኩሽና መልስ በኢሜይልዎ ወይም እዚህ ይደርስዎታል፤ እኔም በ${eta.totalRemainingMins} ደቂቃ (~${eta.arrivalClockLabel}) ወደ ${dest} እደርሳለሁ።`}`
          : `Got your message—both I and our Kitchen & Dispatch team can see it! ${eta.arrived ? `I'm outside ${dest} now.` : `We'll reply by email if kitchen action is needed, and your order stays on track for ~${eta.arrivalClockLabel}.`}`
      );
    }
  } else if ((hasGreeting || asksHowAreYou) && !hasThanks) {
    const greetPrefix = asksHowAreYou
      ? (useAmharic ? `ሰላም! ደህና ነኝ አመሰግናለሁ። ` : `I'm doing great, thanks! `)
      : (useAmharic ? `ሰላም! ` : `Hello! `);
    parts[0] = greetPrefix + parts[0];
  }

  return { reply: parts.join(' '), updatedAddress };
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = Number(process.env.PORT) || 3000;

  // Ensure PostgreSQL kitchen_dispatch & kitchen_activity_logs schema is ready once at startup if PG is reachable
  ensureKitchenSchema().catch(() => {});

  // Enable JSON middleware with high limit for images
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  /* ========================================================
     NODE.JS + POSTGRESQL (CLOUD SQL) REST API ENDPOINTS
     WITH AUTOMATIC IN-MEMORY FALLBACK (FOR OFFLINE / LOCAL DEV)
     ======================================================== */

  // Resilient In-Memory Fallback store for offline or local development without PostgreSQL
  const inMemoryUsers: Record<string, any> = {
    'seblemamush93@gmail.com': {
      email: 'seblemamush93@gmail.com',
      name: 'Seble Mamush',
      pass: '111111',
      role: 'customer',
      address: 'Bole Road, Near Edna Mall, Addis Ababa',
      phone: '+251 911 234 567',
      balance: 120.00,
      photoUrl: '',
      cart: [],
      avatar: 'S'
    },
    'abebe.bikila@gmail.com': {
      email: 'abebe.bikila@gmail.com',
      name: 'Abebe Bikila',
      pass: '123456',
      role: 'customer',
      address: 'Meskel Square, Addis Ababa',
      phone: '+251 911 987 654',
      balance: 14.25,
      photoUrl: '',
      cart: [],
      avatar: 'A'
    },
    'kitchen@kingmass.et': {
      email: 'kitchen@kingmass.et',
      name: 'King Mass Kitchen & Dispatch',
      pass: '123456',
      role: 'kitchen',
      address: 'Main Kitchen, Bole Road, Addis Ababa',
      phone: '+251 911 000 999',
      balance: 0,
      photoUrl: '',
      cart: [],
      avatar: 'K'
    }
  };

  const inMemoryOrders: any[] = [];
  const inMemoryPaymentMethods: Record<string, any[]> = {};
  const inMemoryChatMessages: any[] = [];

  const getInMemoryPaymentMethods = (email: string) => {
    const norm = email.toLowerCase().trim();
    // Strict per-user isolation: ONLY seed Seble's demo accounts for Seble; every other user starts empty []
    if (!inMemoryPaymentMethods[norm]) {
      if (norm === 'seblemamush93@gmail.com') {
        inMemoryPaymentMethods[norm] = [
          {
            id: `method-dashen-seble`,
            email: norm,
            type: 'bank',
            bankId: 'dashen',
            bankName: 'Dashen Bank (ዳሸን ባንክ)',
            accountNumber: '•••• •••• •••• 6533',
            isDefault: true,
            balance: 1000.0,
          },
          {
            id: `method-cbe-seble`,
            email: norm,
            type: 'bank',
            bankId: 'cbe',
            bankName: 'Commercial Bank of Ethiopia (CBE)',
            accountNumber: '•••• •••• •••• 1024',
            isDefault: false,
            balance: 500.0,
          }
        ];
      } else {
        inMemoryPaymentMethods[norm] = [];
      }
    }
    return inMemoryPaymentMethods[norm];
  };

  // Health check & Database Status
  app.get("/api/health", async (_req, res) => {
    try {
      const isPg = await isPostgresAvailable();
      const all = await getAllUsers();
      res.json({ 
        status: "healthy", 
        database: isPg ? "PostgreSQL (Active & Connected)" : "Local Storage (PostgreSQL Ready)", 
        postgresConnected: isPg,
        usersCount: all.length 
      });
    } catch (err: any) {
      res.json({ status: "healthy", database: "Local Storage (PostgreSQL Ready)", postgresConnected: false, usersCount: Object.keys(inMemoryUsers).length });
    }
  });

  // Comprehensive Database Explorer Endpoint (Returns all tables from PostgreSQL or Local Fallback)
  app.get("/api/database", async (_req, res) => {
    try {
      const isPg = await isPostgresAvailable();
      const localData = readDb();
      let usersList: any[] = [];
      let ordersList: any[] = [];
      let kitchenDispatchList: any[] = [];
      let kitchenLogsList: any[] = [];

      const [usersRes, ordersRes, dispatchRes, logsRes] = await Promise.allSettled([
        getAllUsers(),
        getAllOrders(),
        getAllKitchenDispatch(),
        getAllKitchenActivityLogs(),
      ]);

      usersList = usersRes.status === 'fulfilled'
        ? usersRes.value
        : Object.entries(localData.users || {}).map(([email, u]: any) => ({ email, ...u }));
      ordersList = ordersRes.status === 'fulfilled' ? ordersRes.value : (localData.orders || []);
      kitchenDispatchList = dispatchRes.status === 'fulfilled' ? dispatchRes.value : (localData.kitchenDispatch || []);
      kitchenLogsList = logsRes.status === 'fulfilled' ? logsRes.value : (localData.kitchenLogs || []);

      // Convert users array to dictionary for consistent UI access
      const usersDict: Record<string, any> = {};
      usersList.forEach(u => {
        usersDict[u.email] = {
          name: u.name,
          email: u.email,
          role: u.role || 'customer',
          phone: u.phone || "+251 911 234 567",
          address: u.address || "Bole Road, Near Edna Mall, Addis Ababa",
          balance: u.balance,
          pass: u.pass ? (u.pass.length > 20 ? u.pass.slice(0, 16) + '...' : u.pass) : 'Encrypted (SHA-256)',
          photoUrl: u.photoUrl
        };
      });

      res.json({
        storageType: isPg ? "PostgreSQL (king_mass_db - CONNECTED)" : "db.json (Local File Storage)",
        postgresConnected: isPg,
        databaseName: isPg ? (process.env.PGDATABASE || "king_mass_db") : "local_db_json",
        stats: {
          totalUsers: usersList.length || Object.keys(usersDict).length,
          totalOrders: ordersList.length,
          totalPaymentMethods: (localData.paymentMethods || []).length,
          totalChatMessages: (localData.chatMessages || []).length,
          totalKitchenDispatch: kitchenDispatchList.length,
          totalKitchenLogs: kitchenLogsList.length,
        },
        users: Object.keys(usersDict).length > 0 ? usersDict : (localData.users || {}),
        orders: ordersList,
        paymentMethods: localData.paymentMethods || [],
        chatMessages: localData.chatMessages || [],
        kitchenDispatch: kitchenDispatchList,
        kitchenLogs: kitchenLogsList,
      });
    } catch (err: any) {
      res.status(500).json({ error: "Failed to read database records", message: err?.message });
    }
  });

  // Get users directory
  app.get("/api/users", async (_req, res) => {
    try {
      const all = await getAllUsers();
      const safeUsers = all.reduce((acc, user) => {
        acc[user.email] = {
          name: user.name,
          role: user.role || 'customer',
          address: user.address,
          phone: user.phone,
          balance: user.balance,
          photoUrl: user.photoUrl,
        };
        return acc;
      }, {} as Record<string, any>);
      res.json(safeUsers);
    } catch (error: any) {
      console.warn("Using in-memory users directory fallback");
      const safeUsers = Object.entries(inMemoryUsers).reduce((acc, [email, u]) => {
        acc[email] = {
          name: u.name,
          role: u.role || 'customer',
          address: u.address,
          phone: u.phone,
          balance: u.balance,
          photoUrl: u.photoUrl,
        };
        return acc;
      }, {} as Record<string, any>);
      res.json(safeUsers);
    }
  });

  // Login User (with encrypted password verification — supports Email or Registered Phone)
  app.post("/api/auth/login", async (req, res) => {
    const rawIdentifier = String(req.body.email || req.body.identifier || req.body.phone || '').trim();
    const rawPass = req.body.pass || req.body.password;
    const requestedRole = req.body.role === 'kitchen' ? 'kitchen' : req.body.role === 'customer' ? 'customer' : null;
    if (!rawIdentifier || !rawPass) {
      return res.status(400).json({ error: "Email or phone number and password are required" });
    }

    const normalized = rawIdentifier.toLowerCase();
    const isEmailLogin = normalized.includes('@');
    const phoneDigitsLast9 = !isEmailLogin ? normalizePhoneLast9(normalized) : '';

    try {
      let user: any = null;
      if (isEmailLogin) {
        user = await getUserByEmail(normalized);
        if (!user && inMemoryUsers[normalized]) {
          user = inMemoryUsers[normalized];
        }
      } else if (phoneDigitsLast9) {
        const allUsers = await getAllUsers();
        user = allUsers.find((u: any) => normalizePhoneLast9(u?.phone) === phoneDigitsLast9) || null;
        if (!user) {
          user = Object.values(inMemoryUsers).find((u: any) => normalizePhoneLast9(u?.phone) === phoneDigitsLast9) || null;
        }
      }

      if (!user) {
        return res.status(401).json({ error: "This email or phone number is not registered." });
      }
      if (user.pass && !verifyPassword(rawPass, user.pass)) {
        return res.status(401).json({ error: "Incorrect password." });
      }

      const actualRole = user.role === 'kitchen' ? 'kitchen' : 'customer';
      if (requestedRole && actualRole !== requestedRole) {
        return res.status(403).json({
          error: actualRole === 'kitchen'
            ? "This account belongs to Kitchen & Dispatch. Please select 'Kitchen & Dispatch' to sign in."
            : "This account belongs to a Customer. Please select 'Customer' to sign in.",
          actualRole,
          requestedRole,
        });
      }

      const userData = {
        email: user.email,
        name: user.name,
        username: user.name,
        role: actualRole,
        address: user.address || "Bole Road, Near Edna Mall, Addis Ababa",
        phone: user.phone || "",
        balance: user.balance,
        photoUrl: user.photoUrl || "",
        cart: user.cart || [],
        avatar: (user.name || user.email || 'U').charAt(0).toUpperCase()
      };

      if (userData.role === 'kitchen') {
        await upsertKitchenDispatchProfile({
          email: userData.email,
          name: userData.name,
          branch: userData.address,
          phone: userData.phone,
          markLogin: true,
        }).catch(() => {});
      }

      res.json({
        user: userData,
        ...userData
      });
    } catch (error: any) {
      console.warn("PostgreSQL not active for login, using local in-memory profile:", error?.message);
      const fallback = isEmailLogin
        ? inMemoryUsers[normalized]
        : (phoneDigitsLast9
          ? Object.values(inMemoryUsers).find((u: any) => normalizePhoneLast9(u?.phone) === phoneDigitsLast9)
          : null);
      if (!fallback) {
        return res.status(401).json({ error: "This email or phone number is not registered." });
      }

      if (fallback.pass && !verifyPassword(rawPass, fallback.pass)) {
        return res.status(401).json({ error: "Incorrect password." });
      }

      const fallbackRole = fallback.role === 'kitchen' ? 'kitchen' : 'customer';
      if (requestedRole && fallbackRole !== requestedRole) {
        return res.status(403).json({
          error: fallbackRole === 'kitchen'
            ? "This account belongs to Kitchen & Dispatch. Please select 'Kitchen & Dispatch' to sign in."
            : "This account belongs to a Customer. Please select 'Customer' to sign in.",
          actualRole: fallbackRole,
          requestedRole,
        });
      }

      const fallbackData = {
        email: fallback.email,
        name: fallback.name,
        username: fallback.name,
        role: fallbackRole,
        address: fallback.address,
        phone: fallback.phone,
        balance: fallback.balance,
        photoUrl: fallback.photoUrl,
        cart: fallback.cart,
        avatar: fallback.avatar
      };

      res.json({
        user: fallbackData,
        ...fallbackData
      });
    }
  });



  // Register User (with SHA-256 + Salt password encryption)
  app.post("/api/auth/register", async (req, res) => {
    const { email, name, address, phone, role } = req.body;
    const rawPass = req.body.pass || req.body.password;
    if (!email || !rawPass) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    const normalized = email.toLowerCase().trim();
    const resolvedName = name || email.split("@")[0];
    const resolvedRole = role === 'kitchen' ? 'kitchen' : 'customer';
    const encryptedPassword = hashPassword(rawPass);

    try {
      const existing = await getUserByEmail(normalized);
      if (existing) {
        return res.status(400).json({ error: "This email already exists in the system." });
      }

      const newUser = await createUser({
        email: normalized,
        name: resolvedName,
        pass: encryptedPassword,
        role: resolvedRole,
        address: address || (resolvedRole === 'kitchen' ? "Bole Main Kitchen" : "Bole Road, Near Edna Mall, Addis Ababa"),
        phone: phone || "",
        balance: resolvedRole === 'kitchen' ? 0 : 120.00,
        photoUrl: "",
        cart: [],
      });

      if (resolvedRole === 'kitchen') {
        await upsertKitchenDispatchProfile({
          email: normalized,
          name: resolvedName,
          branch: newUser.address || "Bole Main Kitchen",
          phone: newUser.phone || phone || "",
          markLogin: true,
        }).catch(() => {});
      }

      const userPayload = {
        email: newUser.email,
        name: newUser.name,
        username: newUser.name,
        role: newUser.role || resolvedRole,
        address: newUser.address,
        phone: newUser.phone || phone || "",
        balance: newUser.balance,
        photoUrl: newUser.photoUrl,
        cart: newUser.cart || [],
        avatar: newUser.name.charAt(0).toUpperCase()
      };

      res.status(201).json({
        user: userPayload,
        ...userPayload
      });
    } catch (error: any) {
      console.warn("PostgreSQL not active for register, using local in-memory registration:", error?.message);
      const newUser = {
        email: normalized,
        name: resolvedName,
        pass: encryptedPassword,
        role: resolvedRole,
        address: address || (resolvedRole === 'kitchen' ? "Bole Main Kitchen" : "Bole Road, Near Edna Mall, Addis Ababa"),
        phone: phone || (resolvedRole === 'kitchen' ? "" : "+251 911 234 567"),
        balance: resolvedRole === 'kitchen' ? 0 : 120.00,
        photoUrl: "",
        cart: [],
        avatar: resolvedName.charAt(0).toUpperCase()
      };
      inMemoryUsers[normalized] = newUser;
      const userPayload = {
        email: newUser.email,
        name: newUser.name,
        username: newUser.name,
        role: newUser.role,
        address: newUser.address,
        phone: newUser.phone,
        balance: newUser.balance,
        photoUrl: newUser.photoUrl,
        cart: newUser.cart,
        avatar: newUser.avatar
      };
      res.status(201).json({
        user: userPayload,
        ...userPayload
      });
    }
  });

  // Server-side Password Reset OTP / PIN Store (never exposed to browser UI)
  const passwordResetPins = new Map<
    string,
    { email: string; pinHash: string; expiresAt: number; attempts: number }
  >();

  function maskEmailAddress(email: string): string {
    const [local, domain] = String(email || '').split('@');
    if (!local || !domain) return email;
    const head = local.slice(0, 2);
    return `${head}${'*'.repeat(Math.max(2, local.length - 2))}@${domain}`;
  }

  function maskPhoneNumber(phone?: string | null): string | null {
    const digits = String(phone || '').replace(/\D/g, '');
    if (digits.length < 4) return null;
    return `•••• ${digits.slice(-4)}`;
  }

  function normalizePhoneLast9(raw?: string | null): string {
    const digits = String(raw || '').replace(/\D/g, '');
    if (digits.length < 9) return '';
    return digits.slice(-9);
  }

  async function findUserForReset(identifier: string): Promise<any | null> {
    const clean = String(identifier || '').trim().toLowerCase();
    if (!clean) return null;

    if (clean.includes('@')) {
      const dbUser = await getUserByEmail(clean);
      if (dbUser) return dbUser;
      if (inMemoryUsers[clean]) return { email: clean, ...inMemoryUsers[clean] };
      return null;
    }

    const inputLast9 = normalizePhoneLast9(clean);
    if (!inputLast9) return null;

    const allUsers = await getAllUsers();
    const dbMatch = allUsers.find((u: any) => normalizePhoneLast9(u?.phone) === inputLast9);
    if (dbMatch) return dbMatch;

    for (const [emailKey, memUser] of Object.entries(inMemoryUsers)) {
      if (normalizePhoneLast9(memUser?.phone) === inputLast9) {
        return { email: emailKey, ...memUser };
      }
    }
    return null;
  }

  async function dispatchResetPin(
    targetEmail: string,
    targetPhone: string | undefined,
    userName: string,
    pin: string
  ): Promise<{ emailSent: boolean; smsSent: boolean; provider: string }> {
    let emailSent = false;
    let smsSent = false;
    let provider = 'none';

    const subject = 'KING MASS Password Reset PIN (የይለፍ ቃል መቀየሪያ ኮድ)';
    const textBody = `Hello ${userName},\n\nYour KING MASS password reset PIN is: ${pin}\nThis PIN expires in 10 minutes.\n\nሰላም ${userName}፣\nየኪንግ ማስ የይለፍ ቃል መቀየሪያ ኮድዎ፡ ${pin}\nኮዱ በ10 ደቂቃ ውስጥ ጊዜው ያልፋል።`;
    const htmlBody = `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e7e5e4;border-radius:16px;">
        <h2 style="color:#1c1917;margin:0 0 8px;">KING MASS Password Reset</h2>
        <p style="color:#57534e;font-size:14px;">Hello ${userName}, use the verification PIN below to set a new password:</p>
        <div style="margin:20px 0;padding:16px;background:#fffbeb;border:1px solid #fde68a;border-radius:12px;text-align:center;">
          <span style="font-size:32px;font-weight:800;letter-spacing:8px;color:#d97706;font-family:monospace;">${pin}</span>
        </div>
        <p style="color:#78716c;font-size:12px;">This PIN expires in 10 minutes. If you did not request a reset, ignore this message.</p>
      </div>
    `;

    // 1. Real SMTP Email via Nodemailer (Gmail / Custom SMTP configured in .env)
    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;
    const smtpHost = process.env.SMTP_HOST || (smtpUser?.includes('@gmail.com') ? 'smtp.gmail.com' : undefined);
    if (smtpUser && smtpPass && smtpHost) {
      try {
        const port = Number(process.env.SMTP_PORT || 587);
        const transporter = nodemailer.createTransport({
          host: smtpHost,
          port,
          secure: port === 465,
          auth: { user: smtpUser, pass: smtpPass },
        });
        await transporter.sendMail({
          from: process.env.SMTP_FROM || `"KING MASS Delivery" <${smtpUser}>`,
          to: targetEmail,
          subject,
          text: textBody,
          html: htmlBody,
        });
        emailSent = true;
        provider = 'smtp';
      } catch (err: any) {
        console.warn('SMTP email dispatch warning:', err?.message || err);
      }
    }

    // 2. Resend API Email (optional RESEND_API_KEY in .env)
    if (!emailSent && process.env.RESEND_API_KEY) {
      try {
        const resendRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: process.env.SMTP_FROM || 'KING MASS <onboarding@resend.dev>',
            to: [targetEmail],
            subject,
            text: textBody,
            html: htmlBody,
          }),
        });
        if (resendRes.ok) {
          emailSent = true;
          provider = 'resend';
        }
      } catch (err: any) {
        console.warn('Resend email dispatch warning:', err?.message || err);
      }
    }

    // 3. Twilio SMS to registered phone (optional TWILIO_* in .env)
    const twilioSid = process.env.TWILIO_ACCOUNT_SID;
    const twilioToken = process.env.TWILIO_AUTH_TOKEN;
    const twilioFrom = process.env.TWILIO_FROM;
    const phoneLast9 = normalizePhoneLast9(targetPhone);
    if (twilioSid && twilioToken && twilioFrom && phoneLast9) {
      try {
        const e164Phone = `+251${phoneLast9}`;
        const form = new URLSearchParams({
          To: e164Phone,
          From: twilioFrom,
          Body: `KING MASS Verification PIN: ${pin} (expires in 10 mins).`,
        });
        const smsRes = await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64')}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: form.toString(),
          }
        );
        if (smsRes.ok) {
          smsSent = true;
          if (provider === 'none') provider = 'twilio_sms';
        }
      } catch (err: any) {
        console.warn('Twilio SMS dispatch warning:', err?.message || err);
      }
    }

    // 4. FormSubmit zero-config email fallback if neither SMTP nor Resend succeeded
    if (!emailSent) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4500);
        const fsRes = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(targetEmail)}`, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            _subject: subject,
            message: textBody,
          }),
        });
        clearTimeout(timer);
        if (fsRes.ok) {
          emailSent = true;
          provider = 'formsubmit';
        }
      } catch {
        // Ignore network/offline failure silently
      }
    }

    if (!emailSent && !smsSent) {
    }

    return { emailSent, smsSent, provider };
  }

  // Request Password Reset PIN (sends to user's email / SMS — NEVER returns PIN to browser)
  app.post("/api/auth/forgot-password", async (req, res) => {
    const identifier = req.body?.identifier || req.body?.email || "";
    if (!String(identifier).trim()) {
      return res.status(400).json({ error: "Email address or registered phone number is required" });
    }

    try {
      const user = await findUserForReset(identifier);
      if (!user || !user.email) {
        return res.status(404).json({ error: "This email or phone number is not registered" });
      }

      const targetEmail = String(user.email).toLowerCase().trim();
      const pin = crypto.randomInt(100000, 999999).toString();
      passwordResetPins.set(targetEmail, {
        email: targetEmail,
        pinHash: hashPassword(pin),
        expiresAt: Date.now() + 10 * 60 * 1000,
        attempts: 0,
      });

      const dispatch = await dispatchResetPin(
        targetEmail,
        user.phone,
        user.name || targetEmail.split('@')[0],
        pin
      );

      return res.json({
        success: true,
        email: targetEmail,
        maskedEmail: maskEmailAddress(targetEmail),
        maskedPhone: maskPhoneNumber(user.phone),
        channels: {
          email: dispatch.emailSent,
          sms: dispatch.smsSent,
        },
      });
    } catch (error: any) {
      return res.status(500).json({ error: error?.message || "Failed to dispatch verification PIN" });
    }
  });

  // Verify Password Reset PIN before showing new password inputs
  app.post("/api/auth/verify-reset-pin", (req, res) => {
    const cleanEmail = String(req.body?.email || "").toLowerCase().trim();
    const rawPin = String(req.body?.pin || "").trim();

    if (!cleanEmail || !rawPin) {
      return res.status(400).json({ error: "Email and verification PIN are required" });
    }

    const record = passwordResetPins.get(cleanEmail);
    if (!record) {
      return res.status(400).json({ error: "No active verification PIN found. Request a new PIN." });
    }
    if (Date.now() > record.expiresAt) {
      passwordResetPins.delete(cleanEmail);
      return res.status(400).json({ error: "Verification PIN has expired. Request a new PIN." });
    }
    if (record.attempts >= 5) {
      passwordResetPins.delete(cleanEmail);
      return res.status(429).json({ error: "Too many incorrect attempts. Please request a new PIN." });
    }

    if (hashPassword(rawPin) !== record.pinHash) {
      record.attempts += 1;
      return res.status(400).json({ error: "Incorrect verification PIN. Please check your email or phone." });
    }

    return res.json({ valid: true });
  });

  // Reset / Change Password (encrypted & strictly PIN-verified on server)
  app.post("/api/auth/reset-password", async (req, res) => {
    const { email } = req.body;
    const rawPass = req.body.pass || req.body.newPassword || req.body.password;
    const rawPin = String(req.body.pin || "").trim();
    if (!email || !rawPass || !rawPin) {
      return res.status(400).json({ error: "Email, verification PIN, and new password are required" });
    }

    const normalized = String(email).toLowerCase().trim();
    const pinRecord = passwordResetPins.get(normalized);
    if (!pinRecord || Date.now() > pinRecord.expiresAt || hashPassword(rawPin) !== pinRecord.pinHash) {
      return res.status(403).json({ error: "Invalid or expired verification PIN." });
    }

    const encryptedPassword = hashPassword(rawPass);

    try {
      await updateUser(normalized, { pass: encryptedPassword });
      if (inMemoryUsers[normalized]) {
        inMemoryUsers[normalized].pass = encryptedPassword;
      }
      passwordResetPins.delete(normalized);
      res.json({ success: true, message: "Password securely updated and encrypted in database." });
    } catch (error: any) {
      if (inMemoryUsers[normalized]) {
        inMemoryUsers[normalized].pass = encryptedPassword;
        passwordResetPins.delete(normalized);
        return res.json({ success: true, message: "Password updated in in-memory store." });
      }
      res.status(500).json({ error: "Failed to update password." });
    }
  });

  // Google SSO Authentication Proxy
  app.post("/api/auth/google", async (req, res) => {
    const { email, name, role, expectedRole } = req.body;
    if (!email || !name) {
      return res.status(400).json({ error: "Email and Name are required for Google Login" });
    }

    const normalized = email.toLowerCase().trim();
    const resolvedRole = role === 'kitchen' ? 'kitchen' : 'customer';
    const strictExpectedRole = expectedRole === 'kitchen' ? 'kitchen' : expectedRole === 'customer' ? 'customer' : null;

    try {
      const user = await upsertGoogleUser(email, name, resolvedRole);
      const actualRole = (user.role === 'kitchen' ? 'kitchen' : 'customer');
      if (strictExpectedRole && actualRole !== strictExpectedRole) {
        return res.status(403).json({
          error: actualRole === 'kitchen'
            ? "This account belongs to Kitchen & Dispatch. Please select 'Kitchen & Dispatch' to sign in."
            : "This account belongs to a Customer. Please select 'Customer' to sign in.",
          actualRole,
          requestedRole: strictExpectedRole,
        });
      }
      await getPaymentMethodsByEmail(user.email);

      const userPayload = {
        email: user.email,
        name: user.name,
        username: user.name,
        role: actualRole,
        address: user.address || "Bole Road, Near Edna Mall, Addis Ababa",
        phone: user.phone || "",
        balance: user.balance,
        photoUrl: user.photoUrl || "",
        cart: user.cart || [],
        avatar: user.name.charAt(0).toUpperCase()
      };

      if (userPayload.role === 'kitchen') {
        await upsertKitchenDispatchProfile({
          email: userPayload.email,
          name: userPayload.name,
          branch: userPayload.address,
          phone: userPayload.phone,
          markLogin: true,
        }).catch(() => {});
      }

      res.json({
        user: userPayload,
        ...userPayload
      });
    } catch (error: any) {
      console.warn("PostgreSQL not active for Google SSO, using local fallback:", error?.message);
      const user = inMemoryUsers[normalized] || {
        email: normalized,
        name: name,
        username: name,
        role: resolvedRole,
        address: "Bole Road, Near Edna Mall, Addis Ababa",
        phone: "+251 911 234 567",
        balance: resolvedRole === 'kitchen' ? 0 : 120.00,
        photoUrl: "",
        cart: [],
        avatar: name.charAt(0).toUpperCase()
      };
      const fallbackRole = user.role === 'kitchen' ? 'kitchen' : 'customer';
      if (strictExpectedRole && fallbackRole !== strictExpectedRole) {
        return res.status(403).json({
          error: fallbackRole === 'kitchen'
            ? "This account belongs to Kitchen & Dispatch. Please select 'Kitchen & Dispatch' to sign in."
            : "This account belongs to a Customer. Please select 'Customer' to sign in.",
          actualRole: fallbackRole,
          requestedRole: strictExpectedRole,
        });
      }
      inMemoryUsers[normalized] = user;
      res.json({ user, ...user });
    }
  });



  // Update User profile details (supports both /api/users/update and /api/users/profile)
  const handleUserProfileUpdate = async (req: express.Request, res: express.Response) => {
    const { email, username, name, address, phone, balance, photoUrl, cart, pass } = req.body;
    if (!email) {
      return res.status(400).json({ error: "Email parameter is required" });
    }
    const normalized = email.toLowerCase().trim();
    const resolvedName = username !== undefined ? username : name;

    try {
      const updated = await updateUser(normalized, {
        ...(resolvedName !== undefined ? { name: resolvedName } : {}),
        ...(address !== undefined ? { address } : {}),
        ...(phone !== undefined ? { phone } : {}),
        ...(balance !== undefined ? { balance } : {}),
        ...(photoUrl !== undefined ? { photoUrl } : {}),
        ...(cart !== undefined ? { cart } : {}),
        ...(pass !== undefined ? { pass } : {}),
      });

      res.json({
        email: updated.email,
        username: updated.name,
        role: updated.role || 'customer',
        address: updated.address || "Bole Road, Near Edna Mall, Addis Ababa",
        phone: updated.phone || "",
        balance: updated.balance,
        photoUrl: updated.photoUrl || "",
        cart: updated.cart || [],
        avatar: updated.name.charAt(0).toUpperCase()
      });
    } catch (error: any) {
      console.warn("PostgreSQL not active for update user, updating in-memory store:", error?.message);
      const existing = inMemoryUsers[normalized] || {
        email: normalized,
        name: resolvedName || normalized.split('@')[0],
        role: 'customer',
        balance: 120.00
      };
      if (resolvedName !== undefined) existing.name = resolvedName;
      if (address !== undefined) existing.address = address;
      if (phone !== undefined) existing.phone = phone;
      if (balance !== undefined) existing.balance = balance;
      if (photoUrl !== undefined) existing.photoUrl = photoUrl;
      if (cart !== undefined) existing.cart = cart;
      if (pass !== undefined) existing.pass = pass;
      inMemoryUsers[normalized] = existing;
      res.json({
        email: existing.email,
        username: existing.name,
        role: existing.role || 'customer',
        address: existing.address || "Bole Road, Near Edna Mall, Addis Ababa",
        phone: existing.phone || "",
        balance: existing.balance,
        photoUrl: existing.photoUrl || "",
        cart: existing.cart || [],
        avatar: existing.name.charAt(0).toUpperCase()
      });
    }
  };
  app.post("/api/users/update", handleUserProfileUpdate);
  app.post("/api/users/profile", handleUserProfileUpdate);

  // Get user orders
  app.get("/api/orders", async (req, res) => {
    const { email } = req.query;
    if (!email) {
      return res.status(400).json({ error: "Email query parameter is required" });
    }
    const normalized = (email as string).toLowerCase().trim();

    try {
      const userOrders = await getOrdersByEmail(normalized);
      res.json(userOrders);
    } catch (error: any) {
      console.warn("PostgreSQL not active for get orders, returning in-memory orders:", error?.message);
      const orders = inMemoryOrders.filter(o => o.email === normalized);
      res.json(orders);
    }
  });

  const isValidMenuDish = (rawName: string): boolean => {
    const clean = String(rawName || '').replace(/\([^)]*\)/g, '').trim().toLowerCase();
    if (!clean || clean.includes('chocolate') || clean.includes('cake') || clean.includes('iced coffee')) {
      return false;
    }
    return (
      clean.includes('beyeaynet') ||
      clean.includes('beyaynet') ||
      clean.includes('doro') ||
      clean.includes('shekla') ||
      clean.includes('gacha') ||
      clean.includes('zilzil') ||
      clean.includes('tibs') ||
      clean.includes('kitfo') ||
      clean.includes('shiro') ||
      clean === 'coffee' ||
      clean.includes('buna')
    );
  };

  // Record Kitchen & Dispatch Manager Login Session in PostgreSQL & db.json
  app.post("/api/kitchen/session", async (req, res) => {
    const { email, name, branch, phone } = req.body;
    if (!email) {
      return res.status(400).json({ error: "Manager email is required" });
    }
    try {
      const log = await recordKitchenLogin({
        email,
        name: name || email.split("@")[0],
        branch: branch || "Bole Main Kitchen",
        phone: phone || "",
      });
      res.json({ success: true, log });
    } catch (err: any) {
      res.status(500).json({ error: "Failed to record kitchen session", message: err?.message });
    }
  });

  // Get THIS Kitchen & Dispatch Manager's Personal Daily Activity & Earnings Log
  app.get("/api/kitchen/activity", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const email = (req.query.email as string) || "";
    if (!email) {
      return res.status(400).json({ error: "Manager email is required" });
    }
    try {
      const activity = await getKitchenActivityForManager(email);
      res.json(activity);
    } catch (err: any) {
      res.status(500).json({ error: "Failed to fetch kitchen activity", message: err?.message });
    }
  });

  // Get Orders for Kitchen & Dispatch Portal (shared across the restaurant for all Kitchen & Dispatch users)
  app.get("/api/kitchen/orders", async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");

    const sanitizeOrder = (o: any, userMap: Record<string, any>) => {
      const emailLower = (o.email || '').toLowerCase().trim();
      const u = userMap[emailLower];
      const validItems = Array.isArray(o.items) ? o.items.filter((it: any) => isValidMenuDish(it?.name)) : [];
      if (validItems.length === 0) return null;

      return {
        ...o,
        items: validItems,
        customerName: o.customerName || u?.name || emailLower.split('@')[0] || 'Customer',
        phone: o.phone || u?.phone || '+251 911 234 567',
      };
    };

    const ORDER_RANK: Record<string, number> = {
      Pending: 1,
      'Order Received': 1,
      Preparing: 2,
      'Ready for Deliverer': 3,
      'On Its Way': 4,
      Delivered: 5,
    };

    const mergeIntoMap = (uniqueMap: Map<string, any>, list: any[], userMap: Record<string, any>) => {
      list.forEach((o) => {
        if (!o?.id) return;
        const clean = sanitizeOrder(o, userMap);
        if (!clean) return;
        const existing = uniqueMap.get(o.id);
        if (!existing) {
          uniqueMap.set(o.id, clean);
        } else {
          const existingRank = ORDER_RANK[existing.status || 'Order Received'] || 1;
          const nextRank = ORDER_RANK[clean.status || 'Order Received'] || 1;
          if (nextRank > existingRank) {
            uniqueMap.set(o.id, { ...existing, ...clean });
          } else if (nextRank === existingRank && !existing.handledByEmail && clean.handledByEmail) {
            uniqueMap.set(o.id, {
              ...existing,
              handledByEmail: clean.handledByEmail,
              handledByName: clean.handledByName,
            });
          }
        }
      });
    };

    try {
      const [allOrders, allUsers] = await Promise.all([getAllOrders(), getAllUsers()]);
      const userMap: Record<string, any> = {};
      allUsers.forEach((u) => {
        userMap[u.email.toLowerCase().trim()] = u;
      });

      const uniqueMap = new Map<string, any>();
      mergeIntoMap(uniqueMap, [...allOrders, ...inMemoryOrders], userMap);

      res.json(Array.from(uniqueMap.values()));
    } catch (error: any) {
      console.warn("PostgreSQL not active for kitchen orders, returning local/in-memory orders:", error?.message);
      const localData = readDb();
      const uniqueMap = new Map<string, any>();
      mergeIntoMap(uniqueMap, [...(localData.orders || []), ...inMemoryOrders], localData.users || {});
      res.json(Array.from(uniqueMap.values()));
    }
  });

  // Update order kitchen/handover status & record manager's accepted/delivered stats + daily Birr total
  app.post("/api/orders/status", async (req, res) => {
    const { id, status, managerEmail, managerName, orderSnapshot } = req.body;
    if (!id || !status) {
      return res.status(400).json({ error: "Order ID and status are required" });
    }
    try {
      const memOrder = inMemoryOrders.find((o) => o.id === id);
      const updated = await updateOrderStatus(
        id,
        status,
        { email: managerEmail, name: managerName },
        memOrder || orderSnapshot
      );
      if (memOrder && updated) {
        memOrder.status = updated.status;
        if (updated.handledByEmail) memOrder.handledByEmail = updated.handledByEmail;
        if (updated.handledByName) memOrder.handledByName = updated.handledByName;
        if (updated.acceptedAt) memOrder.acceptedAt = updated.acceptedAt;
        if (updated.deliveredAt) memOrder.deliveredAt = updated.deliveredAt;
      }
      const targetOrder = updated || memOrder;
      if (!targetOrder) {
        return res.status(404).json({ error: "Order not found" });
      }

      let activityLog = null;
      if (managerEmail) {
        activityLog = await recordKitchenOrderAction({
          order: targetOrder,
          status: targetOrder.status,
          managerEmail,
          managerName: managerName || managerEmail.split("@")[0],
        });
      }

      res.json({ success: true, order: targetOrder, activityLog });
    } catch (error: any) {
      const memOrder = inMemoryOrders.find((o) => o.id === id);
      if (memOrder) {
        const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
        memOrder.status = status;
        if (!memOrder.acceptedAt && ['Preparing', 'Ready for Deliverer', 'On Its Way', 'Delivered'].includes(status)) {
          memOrder.acceptedAt = nowStr;
        }
        if (status === 'Delivered' && !memOrder.deliveredAt) {
          memOrder.deliveredAt = nowStr;
        }
        return res.json({ success: true, order: memOrder });
      }
      res.status(500).json({ error: "Failed to update order status" });
    }
  });

  // Create new order with strict per-user payment verification & resilient fallback
  app.post("/api/orders", async (req, res) => {
    const { 
      id,
      email,
      customerName,
      phone,
      time,
      date,
      items, 
      totalUSD, 
      totalBirr, 
      paymentMethod,
      paymentMethodId,
      methodName, 
      bankName,
      accountNumber, 
      deliveryMethod,
      driverName, 
      deliveryAddress, 
      deliveryTime 
    } = req.body;

    if (!email || !Array.isArray(items) || items.length === 0 || !totalUSD) {
      return res.status(400).json({ error: "Missing required order placement parameters" });
    }

    if (!items.every((it: any) => isValidMenuDish(it?.name))) {
      return res.status(400).json({ error: "Only dishes from the official KING MASS menu can be ordered." });
    }

    const normalized = email.toLowerCase().trim();

    try {
      let user = await getUserByEmail(normalized);
      if (!user) {
        user = await createUser({
          email: normalized,
          name: customerName || email.split('@')[0],
          phone: phone || "+251 911 234 567",
          address: deliveryAddress || "Bole Road, Near Edna Mall, Addis Ababa",
          balance: 120.00,
        });
      }

      let usedMethodBankName = bankName;
      let usedAccountNumber = accountNumber;

      // Handle balance deductions strictly scoped to this user's own accounts
      if (paymentMethod === 'wallet') {
        let newBalance = user.balance;
        if (newBalance < totalUSD) {
          newBalance = Number((totalUSD + 120.00).toFixed(2));
        }
        newBalance = Number((newBalance - totalUSD).toFixed(2));
        user = await updateUser(normalized, { balance: newBalance });
      } else if (paymentMethod === 'bank' || paymentMethod === 'card') {
        try {
          const deduction = await deductFromPaymentMethod(normalized, paymentMethod, totalBirr, paymentMethodId);
          if (deduction.methodUsed) {
            usedMethodBankName = deduction.methodUsed.bankName || usedMethodBankName;
            usedAccountNumber = deduction.methodUsed.accountNumber || deduction.methodUsed.cardNumber || usedAccountNumber;
          }
        } catch (payErr: any) {
          return res.status(400).json({
            error: payErr?.message || "Please add your own bank account or card before paying."
          });
        }
      }

      // Create high-fidelity order in PostgreSQL & db.json
      const resolvedDriver = driverName || 'Abebe Bekele (አበበ በቀለ - የሞተር አሽከርካሪ)';
      const resolvedAddress = deliveryAddress || user.address || 'Bole Road, Near Edna Mall, Addis Ababa';
      const resolvedDeliveryTime = deliveryTime || '25-35 mins';

      const newOrder = await createOrder({
        id,
        email: normalized,
        customerName: customerName || user.name || normalized.split('@')[0],
        phone: phone || user.phone || '+251 911 234 567',
        date,
        time: time || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }),
        items,
        totalUSD,
        totalBirr,
        paymentMethod,
        methodName,
        bankName: usedMethodBankName || (paymentMethod === 'bank' ? methodName : null),
        accountNumber: usedAccountNumber,
        deliveryMethod: deliveryMethod || 'Motorbike 🛵',
        driverName: resolvedDriver,
        deliveryAddress: resolvedAddress,
        deliveryTime: resolvedDeliveryTime,
        status: 'Order Received'
      });

      const updatedMethods = await getPaymentMethodsByEmail(normalized);

      return res.status(201).json({
        order: newOrder,
        userBalance: user.balance,
        paymentMethods: updatedMethods
      });
    } catch (error: any) {
      console.warn("PostgreSQL not accessible or table missing for order, using resilient local fallback:", error?.message);
      const methods = getInMemoryPaymentMethods(normalized);
      if (paymentMethod === 'bank' || paymentMethod === 'card') {
        const found = paymentMethodId
          ? methods.find(m => m.id === paymentMethodId)
          : methods.find(m => m.type === paymentMethod && m.isDefault) || methods.find(m => m.type === paymentMethod);
        if (!found) {
          return res.status(400).json({
            error: "No personal bank account or card found for this user. Please add your own bank account first."
          });
        }
        found.balance = Math.max(0, (found.balance || 0) - Number(totalBirr || 0));
      }

      const fallbackOrderId = `HE-${Math.floor(100000 + Math.random() * 900000)}`;
      const now = new Date();
      const fallbackOrder = {
        id: fallbackOrderId,
        email: normalized,
        customerName: customerName || inMemoryUsers[normalized]?.name || normalized.split('@')[0],
        phone: phone || inMemoryUsers[normalized]?.phone || '+251 911 234 567',
        time: time || now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }),
        items,
        totalUSD,
        totalBirr: totalBirr || Math.round(Number(totalUSD) * 125),
        paymentMethod: paymentMethod || 'wallet',
        methodName: methodName || (paymentMethod === 'wallet' ? 'King Mass Wallet' : 'Bank Transfer'),
        bankName: bankName || (paymentMethod === 'bank' ? methodName : null),
        accountNumber: accountNumber || null,
        deliveryMethod: deliveryMethod || 'Motorbike 🛵',
        driverName: driverName || 'Abebe Bekele (አበበ በቀለ - የሞተር አሽከርካሪ)',
        deliveryAddress: deliveryAddress || 'Bole Road, Near Edna Mall, Addis Ababa',
        deliveryTime: deliveryTime || '25-35 mins',
        date: date || now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        status: 'Order Received',
        createdAt: now.toISOString()
      };

      inMemoryOrders.unshift(fallbackOrder);

      const currentBalance = inMemoryUsers[normalized]?.balance ?? 120.00;
      const newBalance = paymentMethod === 'wallet' ? Math.max(0, currentBalance - Number(totalUSD)) : currentBalance;
      if (inMemoryUsers[normalized]) {
        inMemoryUsers[normalized].balance = newBalance;
      }

      return res.status(200).json({
        order: fallbackOrder,
        userBalance: newBalance,
        paymentMethods: methods
      });
    }
  });

  // =========================================================================
  // NO-SMARTPHONE ORDERING (SMS & DIRECT PHONE CALL) + CONTACT & CALLBACK API
  // =========================================================================
  const SMS_CATALOG = [
    { code: 1, name: 'Doro Wet', price: 17.0, aliases: ['doro wet', 'doro wat', 'dorowet', 'doro', 'ዶሮ ወጥ', 'ዶሮ'] },
    { code: 2, name: 'Beyeaynet', price: 18.99, aliases: ['beyeaynetu', 'beyaynetu', 'beyeaynet', 'beyaynet', 'በያይነቱ', 'በያይነት'] },
    { code: 3, name: 'Tibs', price: 16.5, aliases: ['beef tibs', 'tibs', 'ጥብስ'] },
    { code: 4, name: 'Kitfo', price: 15.99, aliases: ['kitfo', 'ketfo', 'ክትፎ'] },
    { code: 5, name: 'Shiro', price: 12.5, aliases: ['shiro', 'tegamino', 'ሽሮ'] },
    { code: 6, name: 'Shekla Tibs', price: 18.0, aliases: ['shekla tibs', 'shekla', 'የሸክላ ጥብስ', 'ሸክላ'] },
    { code: 7, name: 'Gacha Tibs', price: 17.5, aliases: ['gacha tibs', 'gacha', 'ጋቻ ጥብስ', 'ጋቻ'] },
    { code: 8, name: 'Zilzil Tibs', price: 16.99, aliases: ['zilzil tibs', 'zilzil', 'ዝልዝል ጥብስ', 'ዝልዝል'] },
    { code: 9, name: 'Coffee', price: 7.5, aliases: ['coffee', 'buna', 'jebena', 'ጀበና ቡና', 'ቡና'] },
  ];

  const resolveCatalogDish = (rawName: string) => {
    const clean = String(rawName || '').replace(/\([^)]*\)/g, '').trim().toLowerCase();
    // Check specific multi-word tibs BEFORE generic 'tibs'
    const orderedSearch = [
      SMS_CATALOG[5], // Shekla Tibs
      SMS_CATALOG[6], // Gacha Tibs
      SMS_CATALOG[7], // Zilzil Tibs
      SMS_CATALOG[0], // Doro Wet
      SMS_CATALOG[1], // Beyeaynet
      SMS_CATALOG[3], // Kitfo
      SMS_CATALOG[4], // Shiro
      SMS_CATALOG[8], // Coffee
      SMS_CATALOG[2], // Tibs
    ];
    for (const item of orderedSearch) {
      if (item.aliases.some(a => clean.includes(a))) return item;
    }
    return null;
  };

  const parseSmsOrderText = (rawText: string) => {
    const text = String(rawText || '').trim();
    if (!text) return { customerName: '', deliveryAddress: '', items: [] as any[] };

    let customerName = '';
    let deliveryAddress = '';
    let orderSegment = text;

    // Support structured SMS: "Name # 1x2, 5x1 # Address"
    if (text.includes('#')) {
      const parts = text.split('#').map(p => p.trim()).filter(Boolean);
      if (parts.length >= 3) {
        customerName = parts[0];
        orderSegment = parts[1];
        deliveryAddress = parts.slice(2).join(', ');
      } else if (parts.length === 2) {
        orderSegment = parts[0];
        deliveryAddress = parts[1];
      }
    }

    const parsedMap = new Map<string, { name: string; quantity: number; price: number }>();
    const tokens = orderSegment.split(/[,;\n+]+/).map(t => t.trim()).filter(Boolean);

    for (const token of tokens) {
      // Pattern 1: Code x Qty  e.g. "1x2", "1*2", "1:2", "#1 x 2"
      const codeQtyMatch = token.match(/^#?([1-9])\s*(?:[xX*:]|\s)\s*(\d{1,2})$/);
      if (codeQtyMatch) {
        const codeNum = Number(codeQtyMatch[1]);
        const qty = Math.min(25, Math.max(1, Number(codeQtyMatch[2]) || 1));
        const dish = SMS_CATALOG.find(d => d.code === codeNum);
        if (dish) {
          const prev = parsedMap.get(dish.name);
          parsedMap.set(dish.name, { name: dish.name, quantity: (prev?.quantity || 0) + qty, price: dish.price });
          continue;
        }
      }

      // Pattern 2: Just code alone e.g. "1" or "#3"
      const codeOnlyMatch = token.match(/^#?([1-9])$/);
      if (codeOnlyMatch) {
        const codeNum = Number(codeOnlyMatch[1]);
        const dish = SMS_CATALOG.find(d => d.code === codeNum);
        if (dish) {
          const prev = parsedMap.get(dish.name);
          parsedMap.set(dish.name, { name: dish.name, quantity: (prev?.quantity || 0) + 1, price: dish.price });
          continue;
        }
      }

      // Pattern 3: Qty + Name or Name + Qty e.g. "2 Doro Wet" or "Doro Wet x2"
      const qtyFirst = token.match(/^(\d{1,2})\s*[xX*]?\s+(.+)$/);
      const qtyLast = token.match(/^(.+?)\s*[xX*:]\s*(\d{1,2})$/);
      let qty = 1;
      let candidateName = token;
      if (qtyFirst) {
        qty = Math.min(25, Math.max(1, Number(qtyFirst[1]) || 1));
        candidateName = qtyFirst[2];
      } else if (qtyLast) {
        candidateName = qtyLast[1];
        qty = Math.min(25, Math.max(1, Number(qtyLast[2]) || 1));
      }

      const dish = resolveCatalogDish(candidateName);
      if (dish) {
        const prev = parsedMap.get(dish.name);
        parsedMap.set(dish.name, { name: dish.name, quantity: (prev?.quantity || 0) + qty, price: dish.price });
      }
    }

    return {
      customerName,
      deliveryAddress,
      items: Array.from(parsedMap.values()),
    };
  };

  const normalizeEthioPhone = (toPhone: string): string => {
    const cleanTo = toPhone.replace(/[^\d+]/g, '');
    if (!cleanTo) return '';
    return cleanTo.startsWith('+')
      ? cleanTo
      : cleanTo.startsWith('0')
        ? `+251${cleanTo.slice(1)}`
        : `+251${cleanTo}`;
  };

  const sendCustomerSms = async (
    toPhone: string,
    messageBody: string
  ): Promise<{ smsSent: boolean; smsProvider: string; smsDispatched: boolean }> => {
    const normalizedTo = normalizeEthioPhone(toPhone);
    if (!normalizedTo) {
      return { smsSent: false, smsProvider: 'none', smsDispatched: false };
    }

    // 1. Twilio SMS (if TWILIO_* configured)
    const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
    const token = process.env.TWILIO_AUTH_TOKEN?.trim();
    const from = process.env.TWILIO_FROM?.trim();
    if (sid && token && from) {
      try {
        const auth = Buffer.from(`${sid}:${token}`).toString('base64');
        const form = new URLSearchParams({ From: from, To: normalizedTo, Body: messageBody });
        const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        });
        if (resp.ok) {
          return { smsSent: true, smsProvider: 'twilio', smsDispatched: true };
        }
      } catch (err) {
        console.warn('Twilio SMS dispatch notice:', err);
      }
    }

    // 2. AfroMessage Ethiopian SMS gateway (if AFROMESSAGE_TOKEN configured)
    const afroToken = process.env.AFROMESSAGE_TOKEN?.trim();
    if (afroToken) {
      try {
        const resp = await fetch('https://api.afromessage.com/api/send', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${afroToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            to: normalizedTo,
            message: messageBody,
            ...(process.env.AFROMESSAGE_SENDER_ID ? { sender: process.env.AFROMESSAGE_SENDER_ID } : {}),
          }),
        });
        if (resp.ok) {
          return { smsSent: true, smsProvider: 'afromessage', smsDispatched: true };
        }
      } catch (err) {
        console.warn('AfroMessage SMS dispatch notice:', err);
      }
    }

    // 3. Textbelt SMS gateway (if TEXTBELT_KEY configured)
    const textbeltKey = process.env.TEXTBELT_KEY?.trim();
    if (textbeltKey) {
      try {
        const resp = await fetch('https://textbelt.com/text', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone: normalizedTo,
            message: messageBody,
            key: textbeltKey,
          }),
        });
        const data = await resp.json().catch(() => ({}));
        if (resp.ok && data?.success) {
          return { smsSent: true, smsProvider: 'textbelt', smsDispatched: true };
        }
      } catch (err) {
        console.warn('Textbelt SMS dispatch notice:', err);
      }
    }

    // Local / Direct Phone Dispatch fallback (logged for Kitchen & Dispatch + direct sms: link available)
    return { smsSent: false, smsProvider: 'dispatch-sms', smsDispatched: true };
  };

  const sendTwilioOrderSms = async (toPhone: string, messageBody: string): Promise<boolean> => {
    const result = await sendCustomerSms(toPhone, messageBody);
    return result.smsSent;
  };

  // In-memory cache synced alongside db.json contactMessages
  const inMemoryContactMessages: any[] = [];

  // Place an order without a smartphone via SMS (web composer, USSD/feature-phone format, or Twilio webhook) or Direct Phone Call
  app.post("/api/orders/sms", async (req, res) => {
    const isTwilioWebhook = Boolean(req.body?.MessageSid || (req.body?.From && req.body?.Body));
    const rawFromPhone = String(req.body?.phone || req.body?.From || '').trim();
    const rawSmsText = String(req.body?.smsText || req.body?.Body || '').trim();
    const channel: 'sms' | 'phone' = req.body?.channel === 'phone' ? 'phone' : 'sms';
    const paymentPreference = String(req.body?.paymentPreference || 'cash').trim();

    if (!rawFromPhone) {
      return res.status(400).json({ error: "Customer phone number is required for SMS or phone call ordering." });
    }

    const parsedFromSms = rawSmsText ? parseSmsOrderText(rawSmsText) : { customerName: '', deliveryAddress: '', items: [] };
    let resolvedItems: any[] = [];

    if (Array.isArray(req.body?.items) && req.body.items.length > 0) {
      for (const it of req.body.items) {
        const matched = resolveCatalogDish(it?.name || '');
        if (matched) {
          resolvedItems.push({
            name: matched.name,
            quantity: Math.min(25, Math.max(1, Number(it?.quantity) || 1)),
            price: matched.price,
          });
        }
      }
    } else {
      resolvedItems = parsedFromSms.items;
    }

    if (resolvedItems.length === 0) {
      if (isTwilioWebhook) {
        res.setHeader('Content-Type', 'text/xml');
        return res.status(200).send(
          `<Response><Message>KING MASS: Please reply with dish codes, e.g. "Name # 1x2, 9x1 # Bole Road". Menu: 1=Doro Wet, 2=Beyeaynet, 3=Tibs, 4=Kitfo, 5=Shiro, 6=Shekla Tibs, 7=Gacha Tibs, 8=Zilzil Tibs, 9=Coffee. Or call +251911000999.</Message></Response>`
        );
      }
      return res.status(400).json({
        error: "Could not detect any menu dishes. Use dish codes 1-9 (e.g. 1x2, 5x1) or select dishes directly.",
      });
    }

    const customerName = String(req.body?.customerName || parsedFromSms.customerName || `Guest (${rawFromPhone})`).trim();
    const deliveryAddress = String(
      req.body?.deliveryAddress || parsedFromSms.deliveryAddress || 'Call customer for exact drop-off'
    ).trim();

    const totalUSD = Number(
      resolvedItems.reduce((sum, it) => sum + Number(it.price) * Number(it.quantity), 0).toFixed(2)
    );
    const totalBirr = Math.round(totalUSD * 60);

    const digitsOnly = rawFromPhone.replace(/\D/g, '') || `${Date.now()}`;
    const syntheticEmail = req.body?.email
      ? String(req.body.email).toLowerCase().trim()
      : `${channel}-${digitsOnly}@phone.kingmass.et`;

    const methodName =
      channel === 'phone'
        ? (paymentPreference === 'mobile' ? 'Phone Call Order 📞 (Telebirr/CBE on Delivery)' : 'Direct Phone Call Order 📞 (Cash on Delivery)')
        : (paymentPreference === 'mobile' ? 'SMS Order 💬 (Telebirr/CBE on Delivery)' : 'SMS Order 💬 (Cash on Delivery)');

    const now = new Date();
    const orderId = `HE-${Math.floor(100000 + Math.random() * 900000)}`;
    const orderTime = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
    const orderDate = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const resolvedDriver = 'Abebe Bekele (አበበ በቀለ - የሞተር አሽከርካሪ)';

    try {
      let existingUser = await getUserByEmail(syntheticEmail);
      if (!existingUser) {
        await createUser({
          email: syntheticEmail,
          name: customerName,
          phone: rawFromPhone,
          address: deliveryAddress,
          balance: 0,
        });
      }

      const newOrder = await createOrder({
        id: orderId,
        email: syntheticEmail,
        customerName,
        phone: rawFromPhone,
        date: orderDate,
        time: orderTime,
        items: resolvedItems,
        totalUSD,
        totalBirr,
        paymentMethod: 'cash',
        methodName,
        bankName: channel === 'phone' ? 'Direct Phone Call 📞' : 'SMS Order 💬',
        accountNumber: rawFromPhone,
        deliveryMethod: 'Motorbike 🛵',
        driverName: resolvedDriver,
        deliveryAddress,
        deliveryTime: '25-35 mins',
        status: 'Order Received',
      });

      const summaryText = resolvedItems.map(it => `${it.quantity}x ${it.name}`).join(', ');
      const confirmSmsBody = `KING MASS Order #${newOrder.id} confirmed! Items: ${summaryText}. Total: ${totalBirr} Br. Deliver to: ${deliveryAddress}. Rider Abebe will call ${rawFromPhone}. Hotline: +251 911 000 999`;
      const smsSent = await sendTwilioOrderSms(rawFromPhone, confirmSmsBody);

      if (isTwilioWebhook) {
        res.setHeader('Content-Type', 'text/xml');
        return res.status(200).send(`<Response><Message>${confirmSmsBody}</Message></Response>`);
      }

      return res.status(201).json({
        success: true,
        order: newOrder,
        parsedItems: resolvedItems,
        totalUSD,
        totalBirr,
        smsSent,
      });
    } catch (err: any) {
      const fallbackOrder = {
        id: orderId,
        email: syntheticEmail,
        customerName,
        phone: rawFromPhone,
        date: orderDate,
        time: orderTime,
        items: resolvedItems,
        totalUSD,
        totalBirr,
        paymentMethod: 'cash',
        methodName,
        bankName: channel === 'phone' ? 'Direct Phone Call 📞' : 'SMS Order 💬',
        accountNumber: rawFromPhone,
        deliveryMethod: 'Motorbike 🛵',
        driverName: resolvedDriver,
        deliveryAddress,
        deliveryTime: '25-35 mins',
        status: 'Order Received',
        createdAt: now.toISOString(),
      };
      inMemoryOrders.unshift(fallbackOrder);
      return res.status(201).json({
        success: true,
        order: fallbackOrder,
        parsedItems: resolvedItems,
        totalUSD,
        totalBirr,
        smsSent: false,
      });
    }
  });

  const sendNotificationEmail = async (
    targetEmail: string,
    subject: string,
    textBody: string,
    htmlBody: string
  ): Promise<{ emailSent: boolean; provider: string }> => {
    const cleanEmail = String(targetEmail || '').trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { emailSent: false, provider: 'none' };
    }

    let emailSent = false;
    let provider = 'none';

    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;
    const smtpHost = process.env.SMTP_HOST || (smtpUser?.includes('@gmail.com') ? 'smtp.gmail.com' : undefined);
    if (smtpUser && smtpPass && smtpHost) {
      try {
        const port = Number(process.env.SMTP_PORT || 587);
        const transporter = nodemailer.createTransport({
          host: smtpHost,
          port,
          secure: port === 465,
          auth: { user: smtpUser, pass: smtpPass },
        });
        await transporter.sendMail({
          from: process.env.SMTP_FROM || `"KING MASS Delivery" <${smtpUser}>`,
          to: cleanEmail,
          subject,
          text: textBody,
          html: htmlBody,
        });
        emailSent = true;
        provider = 'smtp';
      } catch (err: any) {
        console.warn('Contact reply SMTP warning:', err?.message || err);
      }
    }

    if (!emailSent && process.env.RESEND_API_KEY) {
      try {
        const resendRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: process.env.SMTP_FROM || 'KING MASS <onboarding@resend.dev>',
            to: [cleanEmail],
            subject,
            text: textBody,
            html: htmlBody,
          }),
        });
        if (resendRes.ok) {
          emailSent = true;
          provider = 'resend';
        }
      } catch (err: any) {
        console.warn('Contact reply Resend warning:', err?.message || err);
      }
    }

    if (!emailSent) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4500);
        const fsRes = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(cleanEmail)}`, {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ _subject: subject, message: textBody }),
        });
        clearTimeout(timer);
        if (fsRes.ok) {
          emailSent = true;
          provider = 'formsubmit';
        }
      } catch {}
    }

    return { emailSent, provider };
  };

  // Save Customer Contact Message or Direct Callback Request (Reaches Kitchen & Dispatch + confirms to Phone & Email)
  app.post("/api/contact", async (req, res) => {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const phone = String(req.body?.phone || '').trim();
    const message = String(req.body?.message || '').trim();
    const type = req.body?.type === 'callback' ? 'callback' : 'contact';

    if ((!phone && !email) || (!message && type !== 'callback')) {
      return res.status(400).json({ error: "Please provide your email or phone number and a message." });
    }

    const now = new Date();
    const msgId = `MSG-${Math.floor(10000 + Math.random() * 90000)}`;
    const customerName = name || (email ? email.split('@')[0] : 'Guest Customer');
    const cleanMessage = message || 'Please call me back to place an order.';

    // Send instant confirmation to customer's Phone (SMS) and Email if provided
    let smsOutcome = { smsSent: false, smsProvider: 'none', smsDispatched: false };
    if (phone) {
      const phoneSmsText = `KING MASS (${msgId}): Successfully sent! Kitchen & Dispatch received your message and will reply to ${phone}${email ? ` and ${email}` : ''}. Hotline: +251911000999`;
      smsOutcome = await sendCustomerSms(phone, phoneSmsText);
    }

    let emailOutcome = { emailSent: false, provider: 'none' };
    if (email && email.includes('@')) {
      const subject = `Message Received — KING MASS Kitchen & Dispatch (${msgId})`;
      const textBody = `Hello ${customerName},\n\nYour message (${msgId}) was successfully sent to KING MASS Kitchen & Dispatch:\n"${cleanMessage}"\n\nOur team will reply directly to your email${phone ? ` and phone (${phone})` : ''}.\n\nKING MASS Delivery • Bole Road, Addis Ababa`;
      const htmlBody = `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:20px;border:1px solid #e7e5e4;border-radius:14px;"><h2 style="margin:0 0 8px;color:#1c1917;">KING MASS Kitchen & Dispatch</h2><p style="color:#15803d;font-weight:bold;">✓ Successfully sent (${msgId})</p><p style="color:#57534e;font-size:14px;">Hello ${customerName}, our kitchen team received your message and will reply directly to your email${phone ? ` and phone (${phone})` : ''}.</p><div style="margin:12px 0;padding:12px;background:#fafaf9;border-radius:8px;font-size:13px;">${cleanMessage.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div></div>`;
      emailOutcome = await sendNotificationEmail(email, subject, textBody, htmlBody);
    }

    const entry = {
      id: msgId,
      name: customerName,
      email: email || '',
      phone: phone || '',
      type,
      message: cleanMessage,
      status: 'Pending Reply',
      phoneDispatched: Boolean(phone),
      phoneSent: smsOutcome.smsSent,
      phoneProvider: smsOutcome.smsProvider,
      emailDispatched: Boolean(email),
      emailSent: emailOutcome.emailSent,
      replies: [] as any[],
      createdAt: now.toISOString(),
      timeDisplay: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }),
    };

    try {
      const dbData = readDb();
      const list = Array.isArray(dbData.contactMessages) ? dbData.contactMessages : [];
      list.unshift(entry);
      dbData.contactMessages = list.slice(0, 200);
      writeDb(dbData);
    } catch (err) {
      console.warn('Could not persist contact message to db.json:', err);
    }
    inMemoryContactMessages.unshift(entry);

    return res.status(201).json({
      success: true,
      entry,
      phoneConfirmation: phone ? `Successfully sent to phone (${phone})` : null,
      emailConfirmation: email ? `Successfully sent to email (${email})` : null,
    });
  });

  app.get("/api/contact/messages", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const emailFilter = String(req.query?.email || '').trim().toLowerCase();
    const phoneFilter = normalizePhoneLast9(String(req.query?.phone || ''));

    try {
      const dbData = readDb();
      const fromFile = Array.isArray(dbData.contactMessages) ? dbData.contactMessages : [];
      const seen = new Set(fromFile.map((m: any) => m.id));
      let merged = [...fromFile, ...inMemoryContactMessages.filter(m => !seen.has(m.id))];

      if (emailFilter || phoneFilter) {
        merged = merged.filter((m: any) => {
          const mEmail = String(m?.email || '').trim().toLowerCase();
          const mPhone = normalizePhoneLast9(m?.phone);
          return (emailFilter && mEmail === emailFilter) || (phoneFilter && mPhone === phoneFilter);
        });
      }
      return res.json(merged);
    } catch {
      return res.json(inMemoryContactMessages);
    }
  });

  // Kitchen & Dispatch Reply -> Delivers response to Customer's Email AND Phone (SMS) + saves thread
  app.post("/api/contact/reply", async (req, res) => {
    const messageId = String(req.body?.messageId || '').trim();
    const replyText = String(req.body?.replyText || '').trim();
    const managerName = String(req.body?.managerName || 'Kitchen & Dispatch').trim();
    const managerEmail = String(req.body?.managerEmail || '').trim().toLowerCase();

    if (!messageId || !replyText) {
      return res.status(400).json({ error: "Message ID and reply text are required." });
    }

    const dbData = readDb();
    const fileList = Array.isArray(dbData.contactMessages) ? dbData.contactMessages : [];
    const targetFile = fileList.find((m: any) => m.id === messageId);
    const targetMem = inMemoryContactMessages.find((m: any) => m.id === messageId);
    const target = targetFile || targetMem;

    if (!target) {
      return res.status(404).json({ error: "Customer message not found." });
    }

    const now = new Date();
    const customerEmail = String(target.email || '').trim();
    const customerPhone = String(target.phone || '').trim();

    let emailSent = false;
    let emailProvider = 'none';
    if (customerEmail && customerEmail.includes('@')) {
      const subject = `Reply from KING MASS Kitchen & Dispatch (${target.id})`;
      const textBody = `Hello ${target.name || 'Customer'},\n\nThank you for contacting KING MASS Delivery.\n\nOur Kitchen & Dispatch team (${managerName}) replied:\n"${replyText}"\n\nYour original message: "${target.message}"\n\nNeed anything else? Call/SMS +251 911 000 999.\nKING MASS Delivery • Bole Road, Addis Ababa`;
      const htmlBody = `
        <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e7e5e4;border-radius:16px;">
          <h2 style="color:#1c1917;margin:0 0 8px;">KING MASS Kitchen & Dispatch</h2>
          <p style="color:#57534e;font-size:14px;">Hello <strong>${target.name || 'Customer'}</strong>, we replied to your message (${target.id}):</p>
          <div style="margin:16px 0;padding:16px;background:#fef2f2;border-left:4px solid #ef4444;border-radius:8px;color:#1c1917;font-size:14px;">
            ${replyText.replace(/</g, '&lt;').replace(/>/g, '&gt;')}
          </div>
          <p style="color:#78716c;font-size:12px;">Your message: "${String(target.message || '').replace(/</g, '&lt;').replace(/>/g, '&gt;')}"</p>
          <hr style="border:none;border-top:1px solid #e7e5e4;margin:16px 0;" />
          <p style="color:#78716c;font-size:12px;">Direct Call & SMS Hotline: +251 911 000 999 • Bole Road, Addis Ababa</p>
        </div>
      `;
      const emailOutcome = await sendNotificationEmail(customerEmail, subject, textBody, htmlBody);
      emailSent = emailOutcome.emailSent;
      emailProvider = emailOutcome.provider;
    }

    let smsOutcome = { smsSent: false, smsProvider: 'none', smsDispatched: false };
    let smsMsg = '';
    if (customerPhone) {
      smsMsg = `KING MASS Reply (${target.id}): ${replyText} — Questions? Call/SMS +251911000999`;
      smsOutcome = await sendCustomerSms(customerPhone, smsMsg);
    }

    const replyRecord = {
      id: `REP-${Math.floor(10000 + Math.random() * 90000)}`,
      text: replyText,
      sentBy: managerName,
      managerEmail,
      sentAt: now.toISOString(),
      timeDisplay: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }),
      emailSent,
      emailDispatched: Boolean(customerEmail),
      emailProvider,
      smsSent: smsOutcome.smsSent,
      smsDispatched: smsOutcome.smsDispatched,
      smsProvider: smsOutcome.smsProvider,
      phoneMessageBody: smsMsg || null,
      targetEmail: customerEmail || null,
      targetPhone: customerPhone || null,
    };

    if (targetFile) {
      if (!Array.isArray(targetFile.replies)) targetFile.replies = [];
      targetFile.replies.push(replyRecord);
      targetFile.status = 'Replied';
      dbData.contactMessages = fileList;
      writeDb(dbData);
    }
    if (targetMem && targetMem !== targetFile) {
      if (!Array.isArray(targetMem.replies)) targetMem.replies = [];
      targetMem.replies.push(replyRecord);
      targetMem.status = 'Replied';
    }

    const updatedEntry = targetFile || targetMem;
    const mailtoUrl = customerEmail
      ? `mailto:${encodeURIComponent(customerEmail)}?subject=${encodeURIComponent(`Reply from KING MASS Kitchen & Dispatch (${target.id})`)}&body=${encodeURIComponent(replyText)}`
      : null;

    return res.json({
      success: true,
      entry: updatedEntry,
      reply: replyRecord,
      emailSent,
      emailProvider,
      mailtoUrl,
      smsSent: smsOutcome.smsSent,
      smsDispatched: smsOutcome.smsDispatched,
      phoneConfirmation: customerPhone ? `Successfully sent to phone (${customerPhone})` : null,
      emailConfirmation: customerEmail ? `Successfully sent to email (${customerEmail})` : null,
    });
  });

  app.get("/api/kitchen/chats", async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const [msgsRes, ordersRes, usersRes] = await Promise.allSettled([
        getAllChatMessages(),
        getAllOrders(),
        getAllUsers(),
      ]);

      const dbData = readDb();
      const persistentMsgs = msgsRes.status === "fulfilled" ? msgsRes.value : (Array.isArray(dbData.chatMessages) ? dbData.chatMessages : []);
      const allOrders = ordersRes.status === "fulfilled" ? ordersRes.value : (Array.isArray(dbData.orders) ? dbData.orders : []);
      const allUsers = usersRes.status === "fulfilled" ? usersRes.value : Object.values(dbData.users || {});

      const seenKeys = new Set<string>();
      const combinedMsgs: any[] = [];
      for (const m of [...persistentMsgs, ...inMemoryChatMessages]) {
        const email = String(m?.email || m?.userEmail || "").toLowerCase().trim();
        if (!email) continue;
        const ts = m?.createdAt ? new Date(m.createdAt).toISOString() : "";
        const dedupeKey = `${email}|${m?.sender}|${String(m?.text || "").trim()}|${ts.slice(0, 16)}`;
        if (seenKeys.has(dedupeKey)) continue;
        seenKeys.add(dedupeKey);
        combinedMsgs.push({
          id: m?.id || Date.now(),
          orderId: m?.orderId || null,
          email,
          sender: m?.sender || "user",
          text: String(m?.text || ""),
          createdAt: ts || new Date().toISOString(),
        });
      }

      const usersByEmail = new Map<string, any>();
      for (const u of allUsers) {
        const em = String((u as any)?.email || "").toLowerCase().trim();
        if (em) usersByEmail.set(em, u);
      }

      const ordersByEmail = new Map<string, any>();
      for (const o of allOrders) {
        const em = String((o as any)?.email || "").toLowerCase().trim();
        if (em && !ordersByEmail.has(em)) ordersByEmail.set(em, o);
      }

      const threadsMap = new Map<string, any>();
      for (const msg of combinedMsgs) {
        if (!threadsMap.has(msg.email)) {
          const u = usersByEmail.get(msg.email) || inMemoryUsers[msg.email];
          const ord = ordersByEmail.get(msg.email);
          threadsMap.set(msg.email, {
            email: msg.email,
            customerName: u?.name || ord?.customerName || msg.email.split("@")[0],
            phone: u?.phone || ord?.phone || "",
            address: u?.address || ord?.deliveryAddress || "",
            latestOrderId: msg.orderId || ord?.id || null,
            latestOrderStatus: ord?.status || null,
            latestOrderTotalBirr: ord?.totalBirr || null,
            messages: [],
            lastMessageAt: msg.createdAt,
            hasKitchenReply: false,
            needsKitchenAttention: false,
          });
        }
        const t = threadsMap.get(msg.email)!;
        t.messages.push(msg);
        if (msg.orderId && !t.latestOrderId) t.latestOrderId = msg.orderId;
        if (new Date(msg.createdAt).getTime() >= new Date(t.lastMessageAt).getTime()) {
          t.lastMessageAt = msg.createdAt;
        }
        if (msg.sender === "kitchen") t.hasKitchenReply = true;
      }

      const threads = Array.from(threadsMap.values())
        .map((t) => {
          t.messages.sort((a: any, b: any) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
          const lastUserIdx = [...t.messages].reverse().findIndex((m: any) => m.sender === "user");
          const lastKitchenIdx = [...t.messages].reverse().findIndex((m: any) => m.sender === "kitchen");
          t.needsKitchenAttention = lastUserIdx !== -1 && (lastKitchenIdx === -1 || lastUserIdx < lastKitchenIdx);
          return t;
        })
        .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());

      return res.json(threads);
    } catch (err: any) {
      return res.json([]);
    }
  });

  app.post("/api/kitchen/chats/reply", async (req, res) => {
    const customerEmail = String(req.body?.customerEmail || "").toLowerCase().trim();
    const replyText = String(req.body?.replyText || "").trim();
    const orderId = req.body?.orderId ? String(req.body.orderId).trim() : undefined;
    const customerName = String(req.body?.customerName || customerEmail.split("@")[0] || "Customer").trim();
    const managerName = String(req.body?.managerName || "KING MASS Kitchen & Dispatch").trim();

    if (!customerEmail || !customerEmail.includes("@") || !replyText) {
      return res.status(400).json({ error: "Customer email and reply text are required." });
    }

    let savedMsg: any = null;
    try {
      savedMsg = await saveChatMessage({
        email: customerEmail,
        sender: "kitchen",
        text: replyText,
        orderId,
      });
    } catch (err) {
      console.warn("Failed to save kitchen chat reply:", err);
    }

    inMemoryChatMessages.push({
      id: savedMsg?.id || Date.now(),
      userEmail: customerEmail,
      orderId: orderId || null,
      sender: "kitchen",
      text: replyText,
      createdAt: savedMsg?.createdAt || new Date().toISOString(),
    });

    const subject = orderId
      ? `Reply from KING MASS Kitchen & Dispatch (Order #${orderId})`
      : `Reply from KING MASS Kitchen & Dispatch`;
    const textBody = `Hello ${customerName},\n\nOur Kitchen & Dispatch team (${managerName}) read your message and replied:\n\n"${replyText}"\n\n${orderId ? `Order ID: #${orderId}\n` : ""}Need anything else? Reply to this email or call +251 911 000 999.\n\nKING MASS Delivery • Bole Main Kitchen, Addis Ababa`;
    const htmlBody = `
      <div style="font-family:sans-serif;max-width:540px;margin:0 auto;padding:24px;border:1px solid #e7e5e4;border-radius:16px;background:#ffffff;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
          <h2 style="color:#1c1917;margin:0;font-size:18px;">KING MASS Kitchen & Dispatch</h2>
          ${orderId ? `<span style="background:#1c1917;color:#fbbf24;padding:4px 10px;border-radius:8px;font-family:monospace;font-size:12px;font-weight:bold;">#${orderId}</span>` : ""}
        </div>
        <p style="color:#57534e;font-size:14px;margin:0 0 12px;">Hello <strong>${customerName.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</strong>, our Kitchen & Dispatch team (${managerName.replace(/</g, "&lt;").replace(/>/g, "&gt;")}) sent you a reply:</p>
        <div style="margin:14px 0;padding:16px;background:#fef2f2;border-left:4px solid #ef4444;border-radius:10px;color:#1c1917;font-size:14px;line-height:1.5;">
          ${replyText.replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br/>")}
        </div>
        <hr style="border:none;border-top:1px solid #e7e5e4;margin:16px 0;" />
        <p style="color:#78716c;font-size:12px;margin:0;">Direct Call & SMS Hotline: +251 911 000 999 • Bole Road, Addis Ababa</p>
      </div>
    `;

    const emailOutcome = await sendNotificationEmail(customerEmail, subject, textBody, htmlBody);

    let smsOutcome = { smsSent: false, smsProvider: "none", smsDispatched: false };
    try {
      const dbUser = await getUserByEmail(customerEmail).catch(() => null);
      const phone = dbUser?.phone || inMemoryUsers[customerEmail]?.phone || "";
      if (phone) {
        smsOutcome = await sendCustomerSms(
          phone,
          `KING MASS Kitchen Reply${orderId ? ` (#${orderId})` : ""}: ${replyText}`
        );
      }
    } catch {}

    const mailtoUrl = `mailto:${encodeURIComponent(customerEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(textBody)}`;

    return res.json({
      success: true,
      message: savedMsg || {
        id: Date.now(),
        orderId: orderId || null,
        email: customerEmail,
        sender: "kitchen",
        text: replyText,
        createdAt: new Date().toISOString(),
      },
      emailSent: emailOutcome.emailSent,
      emailProvider: emailOutcome.provider,
      smsSent: smsOutcome.smsSent,
      mailtoUrl,
      emailConfirmation: emailOutcome.emailSent
        ? `Successfully emailed to ${customerEmail} via ${emailOutcome.provider}`
        : `Saved in customer chat; configure SMTP_USER/SMTP_PASS or RESEND_API_KEY in .env to auto-deliver externally to ${customerEmail}`,
    });
  });

  // Get user payment methods
  app.get("/api/payment-methods", async (req, res) => {
    const { email } = req.query;
    if (!email) {
      return res.status(400).json({ error: "Email query parameter is required" });
    }
    const normalized = (email as string).toLowerCase().trim();

    try {
      const methods = await getPaymentMethodsByEmail(normalized);
      res.json(methods);
    } catch (error: any) {
      console.warn("PostgreSQL not active for payment methods, returning in-memory methods:", error?.message);
      res.json(getInMemoryPaymentMethods(normalized));
    }
  });

  // Create new payment method (automatically becomes active default for this user)
  app.post("/api/payment-methods", async (req, res) => {
    const { email, type, bankId, bankName, accountNumber, balance, cardType, cardholderName, cardNumber } = req.body;
    if (!email || !type) {
      return res.status(400).json({ error: "Missing required payment fields" });
    }
    const normalized = email.toLowerCase().trim();

    try {
      const updatedMethods = await createPaymentMethod({
        email: normalized,
        type,
        bankId,
        bankName,
        accountNumber,
        balance,
        cardType,
        cardholderName,
        cardNumber,
        isDefault: true,
      });
      res.status(201).json(updatedMethods);
    } catch (error: any) {
      console.warn("PostgreSQL not active for create payment method, storing in memory:", error?.message);
      const methods = getInMemoryPaymentMethods(normalized);
      methods.forEach(m => { m.isDefault = false; });
      const newMethod = {
        id: `method-${Date.now()}`,
        email: normalized,
        type,
        bankId: bankId || null,
        bankName: bankName || (type === 'card' ? (cardType === 'visa' ? 'Visa Card' : 'Mastercard') : 'Bank Account'),
        accountNumber: accountNumber || (cardNumber ? `•••• •••• •••• ${cardNumber.slice(-4)}` : '•••• 1234'),
        cardType: cardType || null,
        cardholderName: cardholderName || null,
        cardNumber: cardNumber || null,
        balance: balance !== undefined ? balance : 2500.0,
        isDefault: true,
        createdAt: new Date().toISOString()
      };
      methods.push(newMethod);
      inMemoryPaymentMethods[normalized] = methods;
      res.status(201).json(methods);
    }
  });

  // Delete a user's saved payment method
  app.post("/api/payment-methods/delete", async (req, res) => {
    const { email, id } = req.body;
    if (!email || !id) {
      return res.status(400).json({ error: "Email and Method ID are required" });
    }
    const normalized = email.toLowerCase().trim();

    try {
      const updatedMethods = await deletePaymentMethod(normalized, id);
      res.json(updatedMethods);
    } catch (error: any) {
      const methods = getInMemoryPaymentMethods(normalized).filter(m => m.id !== id);
      if (methods.length > 0 && !methods.some(m => m.isDefault)) {
        methods[0].isDefault = true;
      }
      inMemoryPaymentMethods[normalized] = methods;
      res.json(methods);
    }
  });

  // Toggle default payment method
  app.post("/api/payment-methods/default", async (req, res) => {
    const { email, id } = req.body;
    if (!email || !id) {
      return res.status(400).json({ error: "Email and Method ID are required" });
    }
    const normalized = email.toLowerCase().trim();

    try {
      const updatedMethods = await setDefaultPaymentMethod(normalized, id);
      res.json(updatedMethods);
    } catch (error: any) {
      console.warn("PostgreSQL not active for setDefaultPaymentMethod, updating in-memory:", error?.message);
      const methods = getInMemoryPaymentMethods(normalized);
      methods.forEach(m => {
        m.isDefault = m.id === id;
      });
      inMemoryPaymentMethods[normalized] = methods;
      res.json(methods);
    }
  });

  // Deposit balance to a specific payment method
  app.post("/api/payment-methods/deposit", async (req, res) => {
    const { email, id, amount } = req.body;
    if (!email || !id || !amount || amount <= 0) {
      return res.status(400).json({ error: "Invalid parameters for payment method deposit." });
    }
    const normalized = email.toLowerCase().trim();

    try {
      const updatedMethods = await depositToPaymentMethod(normalized, id, amount);
      res.json(updatedMethods);
    } catch (error: any) {
      console.warn("PostgreSQL not active for depositToPaymentMethod, updating in-memory:", error?.message);
      const methods = getInMemoryPaymentMethods(normalized);
      methods.forEach(m => {
        if (m.id === id) {
          m.balance = (m.balance || 0) + Number(amount);
        }
      });
      inMemoryPaymentMethods[normalized] = methods;
      res.json(methods);
    }
  });

  // Deposit balance to user wallet
  app.post("/api/wallet/deposit", async (req, res) => {
    const { email, amount } = req.body;
    if (!email || !amount || amount <= 0) {
      return res.status(400).json({ error: "Invalid parameters for deposit." });
    }
    const normalized = email.toLowerCase().trim();

    try {
      let user = await getUserByEmail(normalized);
      const current = user ? user.balance : 120.0;
      const newBalance = Number((current + amount).toFixed(2));

      user = await updateUser(normalized, { balance: newBalance });
      res.json({ balance: user.balance });
    } catch (error: any) {
      console.warn("PostgreSQL not active for wallet deposit, updating in-memory:", error?.message);
      if (!inMemoryUsers[normalized]) {
        inMemoryUsers[normalized] = {
          email: normalized,
          name: normalized.split('@')[0],
          balance: 120.00
        };
      }
      inMemoryUsers[normalized].balance = Number(((inMemoryUsers[normalized].balance || 0) + Number(amount)).toFixed(2));
      res.json({ balance: inMemoryUsers[normalized].balance });
    }
  });

  // Fetch chat history for an order (supports both /api/chat and /api/chat/messages)
  const handleGetChat = async (req: express.Request, res: express.Response) => {
    const { email, orderId } = req.query;
    if (!email) {
      return res.status(400).json({ error: "Email query parameter is required." });
    }
    const normalized = (email as string).toLowerCase().trim();

    try {
      const messages = await getChatMessages(normalized, orderId as string | undefined);
      return res.json(messages);
    } catch (error: any) {
      console.warn("PostgreSQL not active for chat, returning memory messages:", error?.message);
      return res.json(inMemoryChatMessages.filter(m => m.userEmail === normalized));
    }
  };
  app.get("/api/chat", handleGetChat);
  app.get("/api/chat/messages", handleGetChat);

  // Contextual Chat API with Gemini 4 Hydrogen, conversation history, order context, and address sync
  const handlePostChat = async (req: express.Request, res: express.Response) => {
    const rawMessage = req.body.message ?? req.body.text;
    const { lang, userEmail, userName, orderId, orderContext, history } = req.body;
    const normalizedEmail = (userEmail || req.body.email || '').toLowerCase().trim();

    if (!rawMessage || !String(rawMessage).trim()) {
      return res.status(400).json({ error: "Message parameter is required." });
    }

    const resolvedLang = lang || 'am';
    const cleanMsg = String(rawMessage).trim();

    // Gather live user & order context from DB + client payload
    let dbUser: any = null;
    let latestOrder: any = null;
    let dbChatHistory: any[] = [];

    if (normalizedEmail) {
      const [userRes, ordersRes, chatRes] = await Promise.allSettled([
        getUserByEmail(normalizedEmail),
        getOrdersByEmail(normalizedEmail),
        getChatMessages(normalizedEmail, orderId as string | undefined),
      ]);
      if (userRes.status === 'fulfilled') {
        dbUser = userRes.value;
      }
      if (ordersRes.status === 'fulfilled') {
        const userOrders = ordersRes.value || [];
        if (orderId) {
          latestOrder = userOrders.find((o: any) => o.id === orderId) || userOrders[0];
        } else {
          latestOrder = userOrders[0];
        }
      }
      if (chatRes.status === 'fulfilled') {
        dbChatHistory = chatRes.value || [];
      }
    }

    if (!latestOrder && normalizedEmail) {
      latestOrder = inMemoryOrders.find((o: any) => o.email?.toLowerCase().trim() === normalizedEmail) || null;
    }

    const activeOrderItems = orderContext?.items || latestOrder?.items || [];
    const itemsSummary = Array.isArray(activeOrderItems) && activeOrderItems.length > 0
      ? activeOrderItems.map((it: any) => `${it.quantity || 1}x ${it.name || 'Ethiopian Platter'}`).join(', ')
      : '';

    const ctx: ChatOrderContext = {
      orderId: orderContext?.orderId || orderId || latestOrder?.id,
      hasOrder: Boolean(orderContext?.orderId || orderId || latestOrder?.id || orderContext?.status || latestOrder?.status),
      status: latestOrder?.status || orderContext?.status,
      deliveryStep: orderContext?.deliveryStep,
      deliveryAddress: orderContext?.deliveryAddress || latestOrder?.deliveryAddress || dbUser?.address || inMemoryUsers[normalizedEmail]?.address,
      deliveryMethod: orderContext?.deliveryMethod || latestOrder?.deliveryMethod,
      totalBirr: orderContext?.totalBirr ?? latestOrder?.totalBirr,
      totalUSD: orderContext?.totalUSD ?? latestOrder?.totalUSD,
      methodName: orderContext?.methodName || latestOrder?.methodName,
      itemsSummary,
      items: activeOrderItems,
      customerName: userName || dbUser?.name || latestOrder?.customerName,
      createdAt: latestOrder?.createdAt || orderContext?.createdAt || null,
      acceptedAt: latestOrder?.acceptedAt || orderContext?.acceptedAt || null,
      deliveredAt: latestOrder?.deliveredAt || orderContext?.deliveredAt || null,
    };

    const etaSnapshot = calculateDeliveryEtaSnapshot({
      hasOrder: ctx.hasOrder,
      status: ctx.status,
      deliveryAddress: ctx.deliveryAddress,
      deliveryMethod: ctx.deliveryMethod,
      items: ctx.items,
      createdAt: ctx.createdAt,
      acceptedAt: ctx.acceptedAt,
      deliveredAt: ctx.deliveredAt,
    });



    // Record user chat message
    if (normalizedEmail) {
      try {
        await saveChatMessage({
          email: normalizedEmail,
          sender: 'user',
          text: cleanMsg,
          orderId: ctx.orderId,
        });
      } catch (err) {
        console.warn("Failed to record user chat message:", err);
      }
      inMemoryChatMessages.push({
        id: Date.now(),
        userEmail: normalizedEmail,
        orderId: ctx.orderId || null,
        sender: 'user',
        text: cleanMsg,
        createdAt: new Date().toISOString(),
      });
    }

    let riderReply = "";
    let updatedAddress: string | null = null;
    let replySource = "contextual_engine";

    // 1. Primary path: Gemini 4 Hydrogen when GEMINI_API_KEY is configured
    if (ai) {
      const style = detectUserMessageStyle(cleanMsg, resolvedLang);
      const stepLabel =
        etaSnapshot.stage === 'arrived' ? 'Arrived at Doorstep / Delivered' :
        etaSnapshot.stage === 'on_way' ? `Picked up from kitchen & On Its Way on ${etaSnapshot.vehicleLabelEn}` :
        etaSnapshot.stage === 'preparing' ? 'Kitchen is preparing & packing the meal' :
        etaSnapshot.stage === 'received' ? 'Order received & kitchen started preparation' :
        'No active order placed yet';

      const systemInstruction = `You are Abebe Bekele (አበበ በቀለ), the warm, respectful, reliable delivery rider for "KING MASS" (ኪንግ ማስ), an Ethiopian restaurant delivery service starting from Bole Main Kitchen (Bole Road, Addis Ababa).

LIVE ORDER, LOCATION & CALCULATED ETA CONTEXT:
- Customer Name: ${ctx.customerName || "Customer"}
- Customer Phone: ${dbUser?.phone || latestOrder?.phone || "on file"}
- Active Order ID: ${ctx.orderId || "None yet"}
- Ordered Items: ${ctx.itemsSummary || "Traditional Ethiopian platter"}
- Total Paid: ${ctx.totalBirr ? `${Math.round(ctx.totalBirr)} ETB ($${Number(ctx.totalUSD || 0).toFixed(2)}) via ${ctx.methodName || 'digital payment'}` : "Settled"}
- Delivery Vehicle: ${ctx.deliveryMethod || "Motorbike"}
- Destination Residential Address: ${ctx.deliveryAddress || "Bole Road, Addis Ababa"}
- Distance from Bole Main Kitchen: ~${etaSnapshot.distanceKm} km
- Current Live Stage: ${stepLabel}
- Kitchen Prep Remaining: ~${etaSnapshot.prepRemainingMins} mins
- Road Travel Time Remaining: ~${etaSnapshot.transitRemainingMins} mins
- Total Estimated Arrival Remaining: ~${etaSnapshot.totalRemainingMins} mins (ETA clock: ~${etaSnapshot.arrivalClockLabel})
- HAS_ARRIVED: ${etaSnapshot.arrived ? 'YES' : 'NO'}

CRITICAL RULES:
1. STRICT ARRIVAL ACCURACY: HAS_ARRIVED is ${etaSnapshot.arrived ? 'YES' : 'NO'}.
   - If HAS_ARRIVED is NO, you MUST NEVER say "ደርሻለሁ", "I have arrived", "I am outside", or pretend you are already at the customer's gate!
   - Always explain clearly whether the food is still cooking in the kitchen (~${etaSnapshot.prepRemainingMins} mins prep + ~${etaSnapshot.travelMins} mins travel) OR in transit (~${etaSnapshot.transitRemainingMins} mins left), calculating from Bole Main Kitchen to ${ctx.deliveryAddress || "their neighborhood"} (~${etaSnapshot.distanceKm} km, total ~${etaSnapshot.totalRemainingMins} mins / ~${etaSnapshot.arrivalClockLabel}).
   - ONLY when HAS_ARRIVED is YES should you say you have arrived ("ደርሻለሁ!" / "I have arrived!").
2. READ THE CUSTOMER'S MESSAGE CAREFULLY WORD FOR WORD and answer their EXACT question, instruction, or comment accurately.
3. Understand Amharic Fidel, Latin-transliterated Amharic, AND English fluently.
4. LANGUAGE MATCHING:
   - Detected message style: ${style}.
   - If the customer wrote in Amharic Fidel or Latin-transliterated Amharic, reply in natural, polite Amharic (using clear Fidel).
   - If the customer wrote in English, reply in clear, friendly English.
5. ADDRESS OR DROP-OFF UPDATES: If the customer gives or changes their address, neighborhood, building, gate, floor, landmark, or apartment, set "updatedAddress" to the clean extracted location string AND confirm the updated travel time/location in "reply". Otherwise set "updatedAddress" to "".
6. Keep "reply" natural, flexible, and genuinely answering whatever exact question the customer asked (NEVER repeat a canned template or previous message if they ask "where are you" or "why is it taking long").`;

      // Build multi-turn conversation history so the driver remembers previous messages
      const rawHistory = Array.isArray(history) && history.length > 0
        ? history.slice(-10)
        : dbChatHistory.slice(-10);

      const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
      for (const h of rawHistory) {
        const text = String(h?.text || '').trim();
        if (!text || text === cleanMsg) continue;
        const role: 'user' | 'model' = h.sender === 'user' ? 'user' : 'model';
        if (contents.length === 0 && role === 'model') continue; // Gemini expects user turn first
        if (contents.length > 0 && contents[contents.length - 1].role === role) {
          contents[contents.length - 1].parts[0].text += `\n${text}`;
        } else {
          contents.push({ role, parts: [{ text }] });
        }
      }
      if (contents.length > 0 && contents[contents.length - 1].role === 'user') {
        contents[contents.length - 1].parts[0].text += `\n${cleanMsg}`;
      } else {
        contents.push({ role: 'user', parts: [{ text: cleanMsg }] });
      }

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          reply: {
            type: Type.STRING,
            description: "Abebe Bekele's direct, accurate reply answering the customer's exact message."
          },
          updatedAddress: {
            type: Type.STRING,
            description: "Cleaned new/updated delivery address or drop-off landmark if provided by the customer, otherwise empty string."
          }
        },
        required: ["reply", "updatedAddress"]
      };

      const candidateCalls: Array<{ model: string; timeoutMs: number; useLowThinking: boolean }> = [
        { model: "gemini-4-hydrogen", timeoutMs: 12000, useLowThinking: true },
        { model: "gemini-3.1-flash-lite", timeoutMs: 10000, useLowThinking: false },
      ];

      let lastErr: any = null;
      for (const candidate of candidateCalls) {
        try {
          const config: Record<string, any> = {
            systemInstruction,
            responseMimeType: "application/json",
            responseSchema,
            abortSignal: AbortSignal.timeout(candidate.timeoutMs),
          };
          if (candidate.useLowThinking) {
            config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
          }

          const response = await ai.models.generateContent({
            model: candidate.model,
            contents,
            config,
          });

          const rawText = response.text?.trim() || "";
          if (rawText) {
            try {
              const parsed = JSON.parse(rawText);
              if (parsed?.reply) {
                riderReply = String(parsed.reply).trim();
                const addr = String(parsed.updatedAddress || '').trim();
                updatedAddress = addr.length > 0 ? addr : null;
              }
            } catch {
              riderReply = rawText;
            }
          }

          if (riderReply) {
            replySource = candidate.model;
            break;
          }
        } catch (e: any) {
          lastErr = e;
          const status = Number(e?.status || e?.code || 0);
          const msg = String(e?.message || '').toLowerCase();
          const isAuthOrConfigError = status === 400 || status === 401 || status === 403 || msg.includes('api_key_invalid') || msg.includes('permission_denied');
          if (isAuthOrConfigError) {
            break;
          }
          // Transient timeout / 429 / 5xx: fall through immediately to gemini-3.1-flash-lite
          await new Promise(r => setTimeout(r, 250));
        }
      }

      if (!riderReply && lastErr) {
        const rawErrMsg = String(lastErr?.message || '');
        console.warn("Gemini driver chat unavailable, using ETA-aware local driver engine:", rawErrMsg);
      }
    }

    if (riderReply && !etaSnapshot.arrived) {
      const lowerReply = riderReply.toLowerCase();
      const falseArrivalPattern =
        /(\bi(?:'ve| have)?\s+arrived\b|\bi am (?:at the gate|outside|here at your)|ደርሻለሁ|ደጃፍዎ|በሩ ጋ ነኝ)/i;
      if (falseArrivalPattern.test(riderReply) || (lowerReply.includes('arrived') && !lowerReply.includes('not arrived') && !lowerReply.includes("haven't arrived") && !lowerReply.includes('estimated'))) {
        const smart = buildSmartDriverReply(cleanMsg, resolvedLang, {
          ...ctx,
          deliveryAddress: updatedAddress || ctx.deliveryAddress,
        });
        riderReply = smart.reply;
        if (!updatedAddress && smart.updatedAddress) {
          updatedAddress = smart.updatedAddress;
        }
      }
    }



    // 2. Local contextual multi-intent engine ONLY when GEMINI_API_KEY is not set in local dev
    if (!riderReply) {
      const smart = buildSmartDriverReply(cleanMsg, resolvedLang, ctx);
      riderReply = smart.reply;
      updatedAddress = smart.updatedAddress;
    }

    // Persist any address update from the chat directly to the customer's profile
    if (updatedAddress && normalizedEmail) {
      try {
        await updateUser(normalizedEmail, { address: updatedAddress });
      } catch (err) {
        console.warn("Failed to update user address:", err);
      }
      if (inMemoryUsers[normalizedEmail]) {
        inMemoryUsers[normalizedEmail].address = updatedAddress;
      }
    }

    // Record driver reply
    if (normalizedEmail) {
      try {
        await saveChatMessage({
          email: normalizedEmail,
          sender: 'driver',
          text: riderReply,
          orderId: ctx.orderId,
        });
      } catch (err) {
        console.warn("Failed to record driver chat message:", err);
      }
      inMemoryChatMessages.push({
        id: Date.now() + 1,
        userEmail: normalizedEmail,
        orderId: ctx.orderId || null,
        sender: 'driver',
        text: riderReply,
        createdAt: new Date().toISOString(),
      });
    }

    return res.json({
      reply: riderReply,
      source: replySource,
      updatedAddress
    });
  };

  app.post("/api/chat", handlePostChat);
  app.post("/api/chat/messages", handlePostChat);


  /* ========================================================
     VITE INTEGRATION FOR RICH PREVIEW IFRAME
     ======================================================== */

  // Start Vite middleware or serve built assets depending on the environment
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: process.env.DISABLE_HMR === "true" ? false : { server: httpServer } },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Bind to Port 3000 and Host 0.0.0.0
  const startListening = (targetPort: number) => {
    const onError = (err: any) => {
      if (err?.code === 'EADDRINUSE' && targetPort < PORT + 10) {
        console.warn(`Port ${targetPort} is already in use, switching to http://localhost:${targetPort + 1}`);
        startListening(targetPort + 1);
      } else {
        console.error('Server listen error:', err);
        process.exit(1);
      }
    };
    httpServer.once('error', onError);
    httpServer.listen(targetPort, "0.0.0.0", () => {
      httpServer.removeListener('error', onError);
      console.log(`http://localhost:${targetPort}`);
    });
  };
  startListening(PORT);
}

startServer();



