import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  Search, ShoppingCart, Gamepad2, Gift, Zap, UserRound, Sparkles, MessageCircle, Send, ArrowLeft,
  Plus, Minus, ArrowRight, Store, ShieldCheck, CheckCircle2, XCircle,
  Monitor, BadgeCheck, PackageCheck, SlidersHorizontal, ChevronRight, ChevronDown,
  ShoppingBag, Clock3, Heart, Bell, Star, RefreshCw,
  Pencil, Trash2, ImagePlus, ImageOff, Eye, EyeOff, FileText, ClipboardList, X,
  Trophy, Users, Ticket, UserPlus, Globe2, Coins, Headset,
} from 'lucide-react';

declare global {
  interface Window {
    Telegram?: { WebApp?: any };
    google?: { accounts?: { id?: { initialize: (options: any) => void; renderButton: (element: HTMLElement, options: any) => void; prompt: (callback?: (notification: any) => void) => void; } } };
  }
}

type Product = {
  id: number;
  title: string;
  category: string;
  product_type?: string;
  product_details?: string;
  description: string;
  purchase_conditions?: string;
  delivery_method_details?: string;
  fulfillment_time?: string;
  seller_guarantees?: string;
  return_policy?: string;
  additional_instructions?: string;
  price_minor: number;
  currency: string;
  image_url: string;
  delivery_type: string;
  active: boolean;
  source: 'store' | 'marketplace';
  seller_shop_name?: string;
  seller_telegram_id?: number;
  seller_id?: number;
  seller_shop_image_url?: string;
  seller_rating?: number | null;
  seller_review_count?: number;
  seller_description?: string;
  moderation_status?: 'pending' | 'approved' | 'rejected';
  listing_mode?: string; currency_code?: string; currency_stock_minor?: number; currency_min_order_minor?: number;
  stock_quantity?: number;
};

type NexusOfficialStoreProfile = {
  shop_name: string;
  description: string;
  shop_image_url: string;
  updated_at?: string | null;
};

type SellerProfile = {
  id: number;
  telegram_id: number;
  shop_name: string;
  description: string;
  shop_image_url?: string;
  status: 'pending' | 'approved' | 'rejected' | 'suspended';
  created_at?: string | null;
  reviewed_at?: string | null;
};

type MarketplaceProduct = Omit<Product, 'source'> & {
  source?: 'marketplace';
  seller_id: number;
  seller_shop_name: string;
  moderation_status: 'pending' | 'approved' | 'rejected';
};

type SellerProductEditDraft = {
  title: string;
  category: string;
  description: string;
  purchase_conditions: string;
  delivery_method_details: string;
  fulfillment_time: string;
  seller_guarantees: string;
  return_policy: string;
  additional_instructions: string;
  price: string;
  currency: string;
  delivery_type: 'manual' | 'automatic';
  stock_quantity: string;
};

type AdminUser = {
  telegram_id: number;
  account_id: string;
  nickname?: string | null;
  username?: string | null;
  first_name: string;
  last_name?: string | null;
  is_banned: boolean;
  blocked_until?: string | null;
  reason?: string | null;
  funds_frozen?: boolean;
  funds_freeze_reason?: string | null;
  funds_frozen_at?: string | null;
};

type ModeratorAccount = {
  account_id: string;
  nickname: string;
  first_name?: string;
  username?: string | null;
  granted_by: string;
  granted_at: string;
};

type CurrentUser = {
  telegram_id: number;
  account_id: string;
  username?: string | null;
  public_nickname?: string | null;
  public_nickname_required?: boolean;
  bio?: string;
  first_name: string;
  avatar_url?: string;
  seller: SellerProfile | null;
};

type AuthIdentity = {
  provider: 'google' | 'telegram';
  email?: string | null;
  email_verified?: boolean;
};
type SafeDealView = { id:number; product_id:number; product_title?:string; buyer_telegram_id:number; seller_telegram_id:number; amount_minor:number; currency:string; status:string; payout_state?:string; payout_delay_hours?:number; payout_available_at?:string|null; payout_remaining_seconds?:number|null; seller_funds_frozen?:boolean; reviewed?:boolean; dispute_reason?:string|null; paid_at?:string|null; delivered_at?:string|null; completed_at?:string|null; created_at:string };
type NotificationView = { id:number; kind:string; title:string; body:string; read_at?:string|null; created_at:string };
type ExperienceView = {
  xp: number; level: number; level_floor: number; next_level_xp: number | null; progress_percent: number;
  level_color?: string; pinned_level?: number | null;
  level_badges?: Array<{level:number;color:string;title:string;icon:string}>;
  completed_purchases: number; completed_sales: number; reviews_written: number;
  achievements: Array<{id:string;title:string;description:string}>;
  history: Array<{id:number;xp_delta:number;reason:string;description:string;created_at:string; verified_purchase?:boolean}>;
};
type SellerAnalyticsView = {
  period_days:number; products_count:number; active_products_count:number; completed_sales:number;
  revenue_by_currency:Record<string,number>; total_product_views:number;
  products:Array<{id:number;title:string;views:number;completed_sales:number;active:boolean;moderation_status:string}>;
  note:string;
};
type PromoCodeView = {id:number;code:string;discount_percent:number;max_uses:number|null;uses_count:number;expires_at:string|null;is_active:boolean;created_at:string};
type PromoQuoteView = {code:string;discount_percent:number;currency:string;subtotal_minor:number;discount_minor:number;total_minor:number;redemption_enabled:boolean;message:string};
type CommissionEntryView = {id:number;source_type:string;source_id:string;gross_minor:number;commission_minor:number;currency:string;rate_percent:number;status:string;created_at:string};
type CommissionDashboardView = {deal_percent:number;steam_percent:number;totals_minor:Record<string,number>;entries:CommissionEntryView[];steam_orders:Array<{id:number;steam_login:string;region:string;amount_minor:number;supplier_cost_minor:number;platform_commission_minor:number;promo_discount_minor:number;promo_code:string|null;total_minor:number;currency:string;status:string;provider_order_id?:string|null;created_at:string}>};
type SteamCatalogView = {supplier_ready:boolean;supported_regions:string[];currency:string;message:string};
type SteamQuoteView = {amount_minor:number;supplier_cost_minor:number;commission_minor:number;commission_before_discount_minor:number;promo_code:string|null;promo_discount_minor:number;total_minor:number;currency:string;quote_id:string;rate_percent:number};
type FollowedShopView = {seller_id:number;shop_name:string;description:string;shop_image_url:string;follower_count:number};
type ProductConversationView = {
  id: number; product_id: number; buyer_telegram_id: number; seller_telegram_id: number;
  product_title: string; product_image_url: string; product_price_minor: number; currency: string;
  seller_shop_name: string; other_party_label: string; last_message_body: string;
  unread_count?: number; updated_at: string; report_status?: string;
};
type ProductChatMessageView = {
  id: number; conversation_id: number; author_telegram_id: number | string; is_mine: boolean; author_label: string;
  author_avatar_url?: string; body: string; created_at: string;
};
type PublicSellerProfile = {
  id: number; telegram_id: number; shop_name: string; description: string;
  shop_image_url: string; status: string; rating: number | null; review_count: number; follower_count?: number;
  xp?: number; level?: number; level_color?: string; pinned_level?: number | null; pinned_level_color?: string | null;
  rank?: number | null; rank_award?: string | null; completed_sales?: number; verified_shop?: boolean;
  reviews: Array<{id:number; deal_id:number; rating:number; comment:string; buyer_label:string; buyer_avatar_url?:string; created_at:string; verified_purchase?:boolean}>;
};
type PublicMemberProfile = {
  account_id: string; nickname: string; display_name: string; public_nickname?: string | null; bio?: string; avatar_url: string; role_label?: 'АДМИН' | 'МОДЕРАТОР' | null; rewards?: Array<{key:string;source:string;granted_at:string}>;
  xp: number; level: number; level_color: string; completed_purchases: number;
  completed_sales: number; reviews_written: number; joined_at: string | null;
  seller: null | {id:number; shop_name:string; shop_image_url:string; rating:number|null; review_count:number; verified_shop:boolean; rank:number|null};
};
type AuthView = 'signin' | 'login' | 'forgot' | 'complete' | 'reset' | 'verify2fa';

const API = import.meta.env.VITE_API_URL || 'http://localhost:8000';
const publicMemberIdFromLocation = () => {
  const pathMatch = window.location.pathname.match(/^\/profile\/([1-9]\d{0,19})\/?$/);
  return pathMatch?.[1] || new URLSearchParams(window.location.search).get('member') || '';
};
const levelThreshold = (level:number):number => level<=0 ? 0 : level<=10 ? [100,300,600,1000,1500,2200,3000,4000,4600,5200][level-1] : 5200+(level-10)*600+(level-10)*(level-10)*40;
const imageSrc = (value?: string | null) => !value ? '' : value.startsWith('/uploads/') ? `${API}${value}` : value;
const isAccountTopup = (product: Pick<Product,'product_type'|'listing_mode'>) => product.product_type === 'account_topup';
const PRODUCT_REGIONS = [
  ['Global', 'Весь мир (Global)'], ['RU', 'Россия (RU)'], ['EU', 'Европа (EU)'],
  ['US', 'США (US)'], ['CIS', 'СНГ'], ['TR', 'Турция (TR)'], ['KZ', 'Казахстан (KZ)'],
  ['BY', 'Беларусь (BY)'], ['UA', 'Украина (UA)'], ['Other', 'Другой регион'],
] as const;
const GIFT_CARD_CURRENCIES: Record<string, string[]> = {
  Global: ['USD', 'EUR', 'GBP'], RU: ['RUB'], EU: ['EUR'], US: ['USD'],
  CIS: ['RUB', 'USD'], TR: ['TRY'], KZ: ['KZT'], BY: ['BYN'], UA: ['UAH'],
};
const giftCardCurrenciesForRegion = (region: string) => GIFT_CARD_CURRENCIES[region] || ['USD', 'EUR', 'GBP', 'RUB'];
const defaultGiftCardCurrency = (region: string) => giftCardCurrenciesForRegion(region)[0] || 'USD';
const parseProductDetails = (raw?: string): Array<[string,string]> => {
  if (!raw) return [];
  try {
    const value = JSON.parse(raw) as Record<string,unknown>;
    const labels: Record<string,string> = {platform:'Платформа',region:'Регион',denomination:'Номинал / сумма',card_currency:'Валюта карты',target_login:'Логин получателя',level:'Характеристики аккаунта',notes:'Дополнительные параметры'};
    return Object.entries(value).filter(([,item]) => typeof item === 'string' && item.trim()).map(([key,item]) => [labels[key] || key, String(item)]);
  } catch { return []; }
};
const productTypeName = (kind?:string) => ({account:'Игровой аккаунт',account_topup:'Пополнение аккаунта',digital_key:'Цифровой ключ / код',gift_card:'Подарочная карта',service:'Услуга',other:'Другое'} as Record<string,string>)[kind || ''] || 'Цифровой товар';
const productAvailableStock = (product: Pick<Product, 'stock_quantity'>): number => {
  const value = Number(product.stock_quantity);
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
};

// Hide empty/dark placeholder covers that otherwise look like a broken black video panel.
const imageLooksLikeEmptyCover = (image: HTMLImageElement): boolean => {
  if (!image.complete || image.naturalWidth < 2 || image.naturalHeight < 2) return true;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 10;
    canvas.height = 10;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return false;
    context.drawImage(image, 0, 0, 10, 10);
    const pixels = context.getImageData(0, 0, 10, 10).data;
    let total = 0;
    let totalSquared = 0;
    let count = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] < 24) continue;
      const luminance = pixels[i] * 0.2126 + pixels[i + 1] * 0.7152 + pixels[i + 2] * 0.0722;
      total += luminance;
      totalSquared += luminance * luminance;
      count += 1;
    }
    if (!count) return true;
    const average = total / count;
    const deviation = Math.sqrt(Math.max(0, totalSquared / count - average * average));
    return average < 42 && deviation < 17;
  } catch {
    // Cross-origin images without canvas permission remain visible; upload images use CORS.
    return false;
  }
};
const readImageDataUrl = (file: File): Promise<string> => new Promise((resolve, reject) => {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    reject(new Error('Поддерживаются изображения JPG, PNG и WEBP.')); return;
  }
  if (file.size > 5 * 1024 * 1024) { reject(new Error('Изображение должно быть не больше 5 МБ.')); return; }
  const reader = new FileReader();
  reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Не удалось прочитать изображение.'));
  reader.onerror = () => reject(new Error('Не удалось прочитать изображение.'));
  reader.readAsDataURL(file);
});
// The backend stores a compact product taxonomy; these storefront filters map to real product_type/category values and searchable metadata.
const categories = [
  { id: 'all', label: 'Все категории', icon: Sparkles, productTypes: [], aliases: [], baseCategories: [] },
  { id: 'accounts', label: 'Аккаунты', icon: UserRound, productTypes: ['account'], aliases: ['account', 'аккаунт', 'профиль'], baseCategories: [] },
  { id: 'currency', label: 'Игровая валюта', icon: Coins, productTypes: ['currency_topup'], aliases: ['currency_topup', 'валют', 'донат', 'robux', 'v-bucks', 'кристалл', 'монет'], baseCategories: ['gaming'] },
  { id: 'keys', label: 'Ключи (CD-KEY)', icon: Ticket, productTypes: ['digital_key'], aliases: ['digital_key', 'cd-key', 'cd key', 'ключ активации', 'game key'], baseCategories: [] },
  { id: 'skins', label: 'Предметы (скины)', icon: ShieldCheck, productTypes: [], aliases: ['skin', 'skins', 'скин', 'скины', 'предмет', 'item', 'weapon', 'косметик'], baseCategories: ['gaming'] },
  { id: 'services', label: 'Услуги', icon: Zap, productTypes: ['service'], aliases: ['service', 'услуг', 'буст', 'boost', 'coaching'], baseCategories: ['services'] },
  { id: 'subscriptions', label: 'Подписки', icon: BadgeCheck, productTypes: [], aliases: ['subscription', 'подпис', 'nitro', 'premium', 'membership', 'game pass', 'gamepass'], baseCategories: [] },
  { id: 'giftcards', label: 'Подарочные карты', icon: Gift, productTypes: ['gift_card'], aliases: ['gift_card', 'gift card', 'подароч', 'voucher', 'ваучер'], baseCategories: [] },
  { id: 'balance', label: 'Пополнение баланса', icon: Coins, productTypes: ['account_topup'], aliases: ['account_topup', 'balance topup', 'wallet topup', 'пополнение баланса', 'баланс кошелька'], baseCategories: [] },
  { id: 'software', label: 'Программы', icon: Monitor, productTypes: [], aliases: ['software', 'program', 'программ', 'софт', 'utility', 'утилит', 'приложен'], baseCategories: [] },
  { id: 'games', label: 'Игры', icon: Gamepad2, productTypes: ['digital_key'], aliases: ['game', 'игра', 'игр', 'полная версия'], baseCategories: ['gaming'] },
  { id: 'dlc', label: 'DLC и дополнения', icon: PackageCheck, productTypes: [], aliases: ['dlc', 'add-on', 'addon', 'expansion', 'дополнен', 'расширен'], baseCategories: ['gaming'] },
  { id: 'other', label: 'Разное', icon: Sparkles, productTypes: ['other'], aliases: ['misc', 'прочее', 'разное', 'другое'], baseCategories: [] },
];
const landingCategories = [
  { id: 'accounts', title: 'Аккаунты', subtitle: 'Игровые профили и аккаунты', category: 'accounts', query: '', icon: UserRound },
  { id: 'balance', title: 'Пополнение баланса', subtitle: 'Баланс кошельков и сервисов', category: 'balance', query: '', icon: Coins },
  { id: 'games', title: 'Игры', subtitle: 'Полные версии игр и ключи', category: 'games', query: '', icon: Gamepad2 },
  { id: 'skins', title: 'Предметы (скины)', subtitle: 'Скины, предметы и инвентарь', category: 'skins', query: '', icon: ShieldCheck },
];
const matchesMarketCategory = (product: Product, categoryId: string): boolean => {
  if (!categoryId || categoryId === 'all') return true;
  const rule = categories.find(item => item.id === categoryId);
  if (!rule) return true;
  const productType = (product.product_type || '').toLowerCase();
  const productCategory = (product.category || '').toLowerCase();
  const haystack = `${product.title} ${product.description || ''} ${product.product_details || ''} ${product.product_type || ''}`.toLowerCase();
  const typeMatch = rule.productTypes.includes(productType);
  const baseMatch = rule.baseCategories.includes(productCategory);
  const aliasMatch = rule.aliases.some(term => haystack.includes(term));
  if (categoryId === 'games') return aliasMatch || (baseMatch && productType !== 'currency_topup');
  if (categoryId === 'skins' || categoryId === 'dlc') return aliasMatch;
  return typeMatch || aliasMatch || (categoryId === 'services' && baseMatch);
};
const catalogSearchAliases: Record<string, string[]> = {
  cs2: ['cs2', 'counter-strike', 'counter strike'],
  counterstrike2: ['counter-strike', 'counter strike', 'cs2'],
  dota2: ['dota 2', 'dota'],
  pubg: ['pubg', 'playerunknown', 'battleground'],
  rust: ['rust'],
  roblox: ['roblox', 'robux'],
  account: ['account', 'аккаунт', 'профил'],
  currencytopup: ['currency_topup', 'currency', 'валют', 'донат', 'пополн'],
  digitalkey: ['digital_key', 'digital key', 'ключ', 'cd-key', 'cd key'],
  skin: ['skin', 'скин', 'предмет', 'item'],
  subscription: ['subscription', 'подпис', 'sub'],
  giftcard: ['gift_card', 'gift card', 'подароч', 'voucher', 'ваучер'],
  balancetopup: ['balance_topup', 'balance', 'баланс', 'пополн'],
  software: ['software', 'program', 'программ', 'софт', 'utility', 'утилит'],
  games: ['game', 'игр'],
  dlc: ['dlc', 'дополнен', 'expansion'],
  misc: ['misc', 'прочее', 'разное', 'другое'],
};
type LandingGame = { id: string; title: string; compact: string; subtitle: string; query: string; image: string; imageFallback?: string; trailerId?: string; steamAppId?: number };
const landingGames: LandingGame[] = [
  // Curated mixed order — deliberately different from the reference video
  { id: 'gta-vi', title: 'Grand Theft Auto VI', compact: 'GTA VI', subtitle: 'Открытый мир · Криминальный экшен', query: 'Grand Theft Auto VI', image: 'https://www.rockstargames.com/VI/_next/static/media/Jason_and_Lucia_01_landscape.12x2gvspcm_3m.jpg?akim=1&imdensity=1&imwidth=3840', trailerId: 'rz1B4B2yBZY' },
  { id: 'cs2', title: 'Counter-Strike 2', compact: 'CS2', subtitle: 'Аккаунты · Скины · Услуги', query: 'CS2', image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/730/header.jpg', trailerId: 's6BNHro0vSg' },
  { id: 'phantom-blade-zero', title: 'Phantom Blade Zero', compact: 'PHANTOM BLADE', subtitle: 'Kungfupunk · Экшен-RPG', query: 'Phantom Blade Zero', image: 'https://assetsio.gnwcdn.com/PB0-Date_12-11-25-1440x810.jpg?auto=webp&fit=bounds&format=jpg&height=2048&quality=85&width=2048', imageFallback: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/4115450/header.jpg', trailerId: 'qgJBFa952mY' },
  { id: 'dota2', steamAppId: 570, title: 'Dota 2', compact: 'DOTA 2', subtitle: 'Аккаунты · Предметы · Услуги', query: 'DOTA 2', image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/570/header.jpg', trailerId: 'v4hMlDNKCx0' },
  { id: 'doom-dark-ages', steamAppId: 3017860, title: 'DOOM: The Dark Ages', compact: 'DOOM', subtitle: 'Мрачный фэнтези-шутер', query: 'DOOM The Dark Ages', image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/3017860/header.jpg', trailerId: 'xuygn_cq0qE' },
  { id: 'hogwarts-legacy', steamAppId: 990080, title: 'Hogwarts Legacy', compact: 'HOGWARTS', subtitle: 'Магия · Приключение', query: 'Hogwarts Legacy', image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/990080/header.jpg', trailerId: '6H9ONlVdLhs' },
  { id: 'world-of-warcraft', title: 'World of Warcraft', compact: 'WORLD OF WARCRAFT', subtitle: 'MMORPG · Азерот · Приключения', query: 'World of Warcraft', image: 'https://bnetcmsus-a.akamaihd.net/cms/content_entry_media/xs/XS13UOZXJF5Z1776118043147.jpg', trailerId: 'uQuKE0KDgiM' },
  { id: 'pubg', steamAppId: 578080, title: 'PUBG: Battlegrounds', compact: 'PUBG', subtitle: 'PC · Королевская битва', query: 'PUBG', image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/578080/header.jpg', trailerId: 'OUeQjwzSbc4' },
  { id: 'kingdom-come', steamAppId: 1771300, title: 'Kingdom Come: Deliverance II', compact: 'KINGDOM COME', subtitle: 'Средневековая RPG', query: 'Kingdom Come Deliverance', image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1771300/header.jpg', trailerId: '7ynJN-HejlY' },
  { id: 'roblox', title: 'Roblox', compact: 'ROBLOX', subtitle: 'Аккаунты · Валюта · Предметы', query: 'Roblox', image: 'https://prod.assets.earlygamecdn.com/images/RobloxActiveCodes_2023-04-03-130932_hzxi.jpg?transform=Article+Webp', trailerId: 'eAvXhNlO-rA' },
  { id: 'apex', steamAppId: 1172470, title: 'Apex Legends', compact: 'APEX', subtitle: 'Аккаунты · Монеты · Предметы', query: 'Apex', image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1172470/header.jpg', trailerId: 'rqGzujHFcYk' },
  { id: 'gta-v-enhanced', steamAppId: 3240220, title: 'Grand Theft Auto V Enhanced', compact: 'GTA V', subtitle: 'Enhanced · Улучшенная версия для PC', query: 'Grand Theft Auto V Enhanced', image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/3240220/header.jpg', trailerId: 'dtJj0So2yq4' },
  { id: 'skyrim', steamAppId: 489830, title: 'The Elder Scrolls V: Skyrim', compact: 'SKYRIM', subtitle: 'Anniversary Edition · Фэнтези-RPG', query: 'Skyrim', image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/489830/header.jpg', trailerId: 'fIntv_QfQjU' },
  { id: 'rust', steamAppId: 252490, title: 'Rust', compact: 'RUST', subtitle: 'Аккаунты · Предметы · Услуги', query: 'Rust', image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/252490/header.jpg', trailerId: 'ynUzYLpvmXs' },
  { id: 'spider-man-remastered', steamAppId: 1817070, title: 'Marvel’s Spider-Man Remastered', compact: 'SPIDER-MAN', subtitle: 'Marvel · Ремастер для PC', query: 'Spider-Man Remastered', image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1817070/header.jpg', trailerId: '1E051WtpyWg' },
  { id: 'bodycam', steamAppId: 2406770, title: 'Bodycam', compact: 'BODYCAM', subtitle: 'Тактический FPS · Locked & Loaded', query: 'Bodycam', image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2406770/header.jpg', trailerId: 'AQ3DPo2fvSc' },
  { id: 'death-stranding', steamAppId: 1850570, title: 'Death Stranding Director’s Cut', compact: 'DEATH STRANDING', subtitle: 'Director’s Cut · Приключение', query: 'Death Stranding', image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1850570/header.jpg', trailerId: '9sHd62brMtc' },
  { id: 'detroit', steamAppId: 1222140, title: 'Detroit: Become Human', compact: 'DETROIT', subtitle: 'Интерактивная история · Андроиды', query: 'Detroit Become Human', image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1222140/header.jpg', trailerId: 'XnM8DOqO4DM' },
  { id: 'gta-iv', steamAppId: 12210, title: 'Grand Theft Auto IV: Complete Edition', compact: 'GTA IV', subtitle: 'Liberty City · Криминальный экшен', query: 'Grand Theft Auto IV', image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/12210/header.jpg', trailerId: 'mNrm7wqnpVI' },
  { id: 'wardogs', title: 'WARDOGS', compact: 'WARDOGS', subtitle: '100 игроков · Тактические сражения', query: 'WARDOGS', image: 'https://cdn-ext.fanatical.com/production/product/1280x720/ea27adbc-2031-4c0f-bc67-1a5974f115ee.jpeg', imageFallback: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1867240/header.jpg', trailerId: 'CpQnZgZCIo8' },

  // Additional titles from the two reference screenshots
  { id: 'mafia-ii-definitive', steamAppId: 1030830, title: 'Mafia II: Definitive Edition', compact: 'MAFIA II', subtitle: 'Криминальная драма · Empire Bay', query: 'Mafia II', image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1030830/header.jpg', trailerId: 'wHoqwphzhzc' },
  { id: 'mad-max', steamAppId: 234140, title: 'Mad Max', compact: 'MAD MAX', subtitle: 'Пустошь · Автомобильный экшен', query: 'Mad Max', image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/234140/header.jpg', trailerId: 'PNmRG0NaeTA' },
  { id: 'helldivers-2', steamAppId: 553850, title: 'HELLDIVERS 2', compact: 'HELLDIVERS 2', subtitle: 'Кооперативный шутер · За демократию', query: 'HELLDIVERS 2', image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/553850/header.jpg', trailerId: 'oD3pxbG9YYI' },
  { id: 'doom-eternal', steamAppId: 782330, title: 'DOOM Eternal', compact: 'DOOM ETERNAL', subtitle: 'Истребление демонов · FPS', query: 'DOOM Eternal', image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/782330/header.jpg', trailerId: 'IFisdhgQDcw' },
  { id: 'kingdom-come-deliverance', steamAppId: 379430, title: 'Kingdom Come: Deliverance', compact: 'KINGDOM COME', subtitle: 'Историческая RPG · Средневековая Богемия', query: 'Kingdom Come Deliverance', image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/379430/header.jpg', trailerId: 'O63s6n0eYDk' },
  { id: 'gta-episodes-liberty-city', steamAppId: 12220, title: 'Grand Theft Auto: Episodes from Liberty City', compact: 'GTA EPISODES', subtitle: 'The Lost and Damned · The Ballad of Gay Tony', query: 'Episodes from Liberty City', image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/12220/header.jpg', trailerId: 'Hod2zrA4zJI' },
  { id: 'resident-evil-remake-trilogy', steamAppId: 883710, title: 'Resident Evil Remake Trilogy', compact: 'RESIDENT EVIL', subtitle: 'Сборник ремейков · RE2, RE3 и RE4 Gold', query: 'Resident Evil Remake Trilogy', image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/883710/header.jpg', trailerId: 'zn1X-aN0CSs' },
  { id: 'robocop-rogue-city', steamAppId: 1681430, title: 'RoboCop: Rogue City', compact: 'ROBOCOP', subtitle: 'Старый Детройт · Криминальный экшен', query: 'RoboCop Rogue City', image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1681430/header.jpg', trailerId: 'wZxsgScXFHY' },
];;

function NexusTrailerHero({ onChooseGame, onOpenSteam }: {
  onChooseGame: (category: string, query?: string) => void;
  onOpenSteam: () => void;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [failedSteamVideoFor, setFailedSteamVideoFor] = useState<string | null>(null);
  const [steamMedia, setSteamMedia] = useState<Record<string, {
    image?: string; background?: string; video?: string; video_type?: string; poster?: string;
  }>>({});
  const railRef = useRef<HTMLDivElement>(null);
  const activeGame = landingGames[activeIndex] || landingGames[0];

  useEffect(() => {
    const appIds = [...new Set(landingGames.flatMap(game => game.steamAppId ? [game.steamAppId] : []))];
    if (!appIds.length) return;
    const controller = new AbortController();
    fetch(`${API}/api/games/media?app_ids=${appIds.join(',')}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
      .then(response => {
        if (!response.ok) throw new Error('Steam media service unavailable');
        return response.json();
      })
      .then(payload => setSteamMedia(payload?.items && typeof payload.items === 'object' ? payload.items : {}))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const mediaForGame = (game: LandingGame) =>
    game.steamAppId ? steamMedia[String(game.steamAppId)] : undefined;
  const activeMedia = mediaForGame(activeGame);
  const activePoster = activeMedia?.image || activeGame.image;
  const activeBackground = activeMedia?.background || activeMedia?.image || activeGame.image;

  useEffect(() => {
    if (isPaused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => {
      setActiveIndex(current => (current + 1) % landingGames.length);
    }, 12500);
    return () => window.clearInterval(timer);
  }, [isPaused]);

  useEffect(() => {
    const activeButton = railRef.current?.querySelector<HTMLButtonElement>(`[data-game-id="${activeGame.id}"]`);
    activeButton?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
  }, [activeGame.id]);

  const selectAdjacentGame = (direction: -1 | 1) => {
    setActiveIndex(current => (current + direction + landingGames.length) % landingGames.length);
  };

  return <section
    className="market-hero-grid nexus-landing-hero nexus-trailer-hero"
    aria-label="Игровые трейлеры NEXUSPLAY"
    onMouseEnter={() => setIsPaused(true)}
    onMouseLeave={() => setIsPaused(false)}
  >
    <div className="nexus-trailer-rail-wrap">
      <button type="button" className="nexus-trailer-rail-arrow" aria-label="Предыдущие игры" onClick={() => selectAdjacentGame(-1)}>
        <ArrowLeft size={16} />
      </button>
      <div className="nexus-trailer-rail" ref={railRef}>
        {landingGames.map((game, index) => <button
          type="button"
          key={game.id}
          className={'nexus-trailer-game' + (activeIndex === index ? ' is-active' : '')}
          onClick={() => setActiveIndex(index)}
          aria-pressed={activeIndex === index}
          data-game-id={game.id}
          aria-label={'Показать трейлер: ' + game.title}
        >
          <img
            src={mediaForGame(game)?.image || game.image}
            alt=""
            loading="lazy"
            decoding="async"
            onError={event => {
              const image = event.currentTarget;
              const candidates = [
                game.image,
                game.imageFallback,
                game.steamAppId ? `https://cdn.akamai.steamstatic.com/steam/apps/${game.steamAppId}/header.jpg` : undefined,
              ].filter((value): value is string => Boolean(value));
              const current = image.getAttribute('src') || '';
              const currentIndex = candidates.indexOf(current);
              const next = currentIndex < 0
                ? candidates.find(value => value !== current)
                : candidates.slice(currentIndex + 1).find(value => value !== current);
              if (next) image.src = next;
              else image.style.display = 'none';
            }}
          />
          <span className="nexus-trailer-game-shade" aria-hidden="true" />
          <span className="nexus-trailer-game-name">{game.compact}</span>
        </button>)}
      </div>
      <button type="button" className="nexus-trailer-rail-arrow" aria-label="Следующие игры" onClick={() => selectAdjacentGame(1)}>
        <ArrowRight size={16} />
      </button>
    </div>

    <div className="market-hero-main nexus-trailer-stage">
      <div className="nexus-trailer-video" style={{ backgroundImage: 'url(' + activeBackground + ')' }} aria-hidden="true">
        {activeMedia?.video && failedSteamVideoFor !== activeGame.id ? (
          <video
            key={activeGame.id}
            className="nexus-trailer-native-video"
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            poster={activeMedia.poster || activePoster}
            controls={false}
            controlsList="nodownload noplaybackrate noremoteplayback"
            disablePictureInPicture
            disableRemotePlayback
            aria-label={activeGame.title + ' — игровой трейлер'}
            onError={event => { setFailedSteamVideoFor(activeGame.id); event.currentTarget.style.display = 'none'; }}
          >
            <source src={activeMedia.video} type={activeMedia.video_type || 'video/mp4'} />
          </video>
        ) : activeGame.trailerId ? (
          <iframe
            key={activeGame.id}
            className="nexus-trailer-frame"
            src={'https://www.youtube-nocookie.com/embed/' + activeGame.trailerId + '?autoplay=1&mute=1&controls=0&disablekb=1&loop=1&playlist=' + activeGame.trailerId + '&rel=0&playsinline=1&modestbranding=1&iv_load_policy=3&autohide=1&fs=0&cc_load_policy=0'}
            title={activeGame.title + ' — игровой трейлер'}
            allow="autoplay; encrypted-media; picture-in-picture"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : null}
      </div>
      <div className="nexus-trailer-copy">
        <div className="nexus-trailer-kicker"><span /> В ЦЕНТРЕ ВНИМАНИЯ · ТРЕЙЛЕР</div>
        <h1>{activeGame.title}</h1>
        <p>{activeGame.subtitle}. Смотри игровой трейлер и переходи к предложениям сообщества NEXUSPLAY.</p>
        <div className="market-hero-actions nexus-trailer-actions">
          <button className="market-primary-action" onClick={() => onChooseGame('games', activeGame.query)}>
            Смотреть товары <ArrowRight size={16} />
          </button>
          <button className="market-secondary-action" onClick={onOpenSteam}>
            <ShoppingBag size={15} /> Пополнить Steam
          </button>
        </div>
      </div>
      <div className="nexus-trailer-status">ТРЕЙЛЕР · БЕЗ ЗВУКА</div>
      <div className="nexus-trailer-counter">{String(activeIndex + 1).padStart(2, '0')} <span>/ {String(landingGames.length).padStart(2, '0')}</span></div>
    </div>
  </section>;
}
const money = (minor: number, currency: string) =>
  new Intl.NumberFormat('ru-RU', { style: 'currency', currency }).format(minor / 100);
const statusText = (status: SellerProfile['status']) => ({
  pending: 'На проверке', approved: 'Одобрен', rejected: 'Отклонён', suspended: 'Приостановлен',
}[status]);
const productStatusText = (status: MarketplaceProduct['moderation_status']) => ({
  pending: 'На модерации', approved: 'Одобрен', rejected: 'Нужно исправить',
}[status]);
const notificationBodyText = (body: string) => body.replace(/\b(approved|rejected|pending|suspended)\b/gi, (raw) => ({
  approved: 'Одобрено',
  rejected: 'Отклонено',
  pending: 'На рассмотрении',
  suspended: 'Приостановлено',
}[raw.toLowerCase()] || raw));

async function apiRequest(path: string, initData: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers || {});
  if (initData) headers.set('X-Telegram-Init-Data', initData);
  const savedToken = localStorage.getItem('nexus_access_token');
  if (savedToken) headers.set('Authorization', `Bearer ${savedToken}`);
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const response = await fetch(`${API}${path}`, { ...options, headers });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = typeof body.detail === 'string'
      ? body.detail
      : Array.isArray(body.detail)
        ? body.detail.map((item: any) => item?.msg || item?.message || '').filter(Boolean).join('; ') || 'Сервер отклонил запрос.'
        : 'Не удалось выполнить запрос.';
    const error = new Error(detail) as Error & { status?: number };
    error.status = response.status;
    throw error;
  }
  return body;
}

export default function App() {
  const [storeProducts, setStoreProducts] = useState<Product[]>([]);
  const [marketplaceProducts, setMarketplaceProducts] = useState<MarketplaceProduct[]>([]);
  const [sellerProducts, setSellerProducts] = useState<MarketplaceProduct[]>([]);
  const [adminMarketplaceProducts, setAdminMarketplaceProducts] = useState<MarketplaceProduct[]>([]);
  const [adminQueueRefreshing, setAdminQueueRefreshing] = useState(false);
  const [sellerApplications, setSellerApplications] = useState<SellerProfile[]>([]);
  const [adminSellerProfiles, setAdminSellerProfiles] = useState<SellerProfile[]>([]);
  const [adminPanelTab, setAdminPanelTab] = useState<'overview' | 'shops' | 'official' | 'revenue'>('overview');
  const [adminShopFilter, setAdminShopFilter] = useState<'all' | 'pending' | 'approved' | 'rejected' | 'suspended'>('all');
  const [adminShopQuery, setAdminShopQuery] = useState('');
  const [editingAdminShop, setEditingAdminShop] = useState<SellerProfile | null>(null);
  const [adminShopDraft, setAdminShopDraft] = useState({ shop_name: '', description: '' });
  const [adminShopImageDataUrl, setAdminShopImageDataUrl] = useState('');
  const [adminShopRemoveImage, setAdminShopRemoveImage] = useState(false);
  const [adminShopSaving, setAdminShopSaving] = useState(false);
  const [adminShopError, setAdminShopError] = useState('');
  const [officialStoreProfile, setOfficialStoreProfile] = useState<NexusOfficialStoreProfile>({ shop_name: 'NEXUS Store', description: '', shop_image_url: '' });
  const [officialStoreEditorOpen, setOfficialStoreEditorOpen] = useState(false);
  const [officialStoreDraft, setOfficialStoreDraft] = useState({ shop_name: 'NEXUS Store', description: '' });
  const [officialStoreImageDataUrl, setOfficialStoreImageDataUrl] = useState('');
  const [officialStoreRemoveImage, setOfficialStoreRemoveImage] = useState(false);
  const [officialStoreSaving, setOfficialStoreSaving] = useState(false);
  const [officialStoreError, setOfficialStoreError] = useState('');
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([]);
  const [adminAudit, setAdminAudit] = useState<Array<{id:number;admin_telegram_id:number;action:string;target_type:string;target_id:string;details:string;created_at:string}>>([]);
  const [isOwner, setIsOwner] = useState(false);
  const [moderatorAccounts, setModeratorAccounts] = useState<ModeratorAccount[]>([]);
  const [moderatorTargetAccountId, setModeratorTargetAccountId] = useState('');
  const [moderatorSaving, setModeratorSaving] = useState(false);
  const [moderationReason, setModerationReason] = useState('');
  const [temporaryHours, setTemporaryHours] = useState('24');
  const [adminUserQuery, setAdminUserQuery] = useState('');
  const [adminUserSearchBusy, setAdminUserSearchBusy] = useState(false);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [steamCatalog, setSteamCatalog] = useState<SteamCatalogView | null>(null);
  const [steamLogin, setSteamLogin] = useState('');
  const [steamRegion, setSteamRegion] = useState('');
  const [steamAmount, setSteamAmount] = useState('1000');
  const [steamPromoCode, setSteamPromoCode] = useState('');
  const [steamQuote, setSteamQuote] = useState<SteamQuoteView | null>(null);
  const [steamBusy, setSteamBusy] = useState(false);
  const [steamOrderMessage, setSteamOrderMessage] = useState('');
  const [steamPanelOpen, setSteamPanelOpen] = useState(false);
  const [experienceData, setExperienceData] = useState<ExperienceView | null>(null);
  const [followingShops, setFollowingShops] = useState<FollowedShopView[]>([]);
  const [followingIds, setFollowingIds] = useState<number[]>([]);
  const [subscriptionBusy, setSubscriptionBusy] = useState(false);
  const [sellerAnalytics, setSellerAnalytics] = useState<SellerAnalyticsView | null>(null);
  const [sellerAnalyticsLoading, setSellerAnalyticsLoading] = useState(false);
  const [sellerAnalyticsDays, setSellerAnalyticsDays] = useState<7 | 30 | 90>(30);
  const [promoCodes, setPromoCodes] = useState<PromoCodeView[]>([]);
  const [promoDraft, setPromoDraft] = useState({code:'', discount_percent:'10', max_uses:'', expires_at:''});
  const [commissionDashboard, setCommissionDashboard] = useState<CommissionDashboardView | null>(null);
  const [commissionDealDraft, setCommissionDealDraft] = useState('5');
  const [commissionSteamDraft, setCommissionSteamDraft] = useState('5');
  const [commissionSaving, setCommissionSaving] = useState(false);
  const [promoSaving, setPromoSaving] = useState(false);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoQuote, setPromoQuote] = useState<PromoQuoteView | null>(null);
  const [promoQuoteBusy, setPromoQuoteBusy] = useState(false);
  const [myDeals, setMyDeals] = useState<SafeDealView[]>([]);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const accountMenuToggleRef = useRef<HTMLButtonElement>(null);
  const accountMenuDropdownRef = useRef<HTMLDivElement>(null);
  const [accountMenuPosition, setAccountMenuPosition] = useState<{ top: number; left: number; width: number } | null>(null);
  useEffect(() => {
    if (!accountMenuOpen) {
      setAccountMenuPosition(null);
      return;
    }
    const updatePosition = () => {
      const anchor = accountMenuToggleRef.current;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      const width = Math.min(300, Math.max(240, window.innerWidth - 24));
      const left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12));
      const maxTop = Math.max(12, window.innerHeight - Math.min(420, window.innerHeight * 0.7) - 12);
      const top = Math.min(rect.bottom + 8, maxTop);
      setAccountMenuPosition({ top, left, width });
    };
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (accountMenuRef.current?.contains(target) || accountMenuDropdownRef.current?.contains(target)) return;
      setAccountMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAccountMenuOpen(false);
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    window.visualViewport?.addEventListener('resize', updatePosition);
    window.visualViewport?.addEventListener('scroll', updatePosition);
    document.addEventListener('pointerdown', closeOnOutsidePointer, true);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      window.visualViewport?.removeEventListener('resize', updatePosition);
      window.visualViewport?.removeEventListener('scroll', updatePosition);
      document.removeEventListener('pointerdown', closeOnOutsidePointer, true);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [accountMenuOpen]);
  const [supportTopic, setSupportTopic] = useState<'buyers' | 'sellers' | 'deals' | 'account' | null>(null);
  const [selectedDealId, setSelectedDealId] = useState<number | null>(null);
  const [dealCreatingProductId, setDealCreatingProductId] = useState<number | null>(null);
  const [revealedDeliveryMessageIds, setRevealedDeliveryMessageIds] = useState<number[]>([]);
  useEffect(() => {
    if (!myDeals.length) {
      if (selectedDealId !== null) setSelectedDealId(null);
      return;
    }
    if (selectedDealId === null || !myDeals.some(deal => deal.id === selectedDealId)) {
      setSelectedDealId(myDeals[0].id);
    }
  }, [myDeals, selectedDealId]);
  const [favorites, setFavorites] = useState<Product[]>([]);
  const [favoriteKeys, setFavoriteKeys] = useState<string[]>([]);
  const [notifications, setNotifications] = useState<NotificationView[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [detailImageFailed, setDetailImageFailed] = useState(false);
  const [selectedSellerProfile, setSelectedSellerProfile] = useState<PublicSellerProfile | null>(null);
  const [selectedPublicMember, setSelectedPublicMember] = useState<PublicMemberProfile | null>(null);
  const [publicMemberLoading, setPublicMemberLoading] = useState(false);
  const [publicMemberError, setPublicMemberError] = useState('');
  const [publicMemberReturnTab, setPublicMemberReturnTab] = useState('messages');
  const [publicMemberReturnUrl, setPublicMemberReturnUrl] = useState(() => window.location.pathname.startsWith('/profile/') ? '/' : `${window.location.pathname}${window.location.search}${window.location.hash}`);
  const [publicMemberRouteId, setPublicMemberRouteId] = useState(() => publicMemberIdFromLocation());
  const [sellerRanking, setSellerRanking] = useState<Array<{id:number;telegram_id:number;shop_name:string;shop_image_url:string;xp:number;completed_sales:number;rating:number|null;review_count:number;rank:number;award:string|null}>>([]);
  const [sellerProfileLoading, setSellerProfileLoading] = useState(false);
  const [productConversations, setProductConversations] = useState<ProductConversationView[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
  const [productChatMessages, setProductChatMessages] = useState<ProductChatMessageView[]>([]);
  const [productChatDraft, setProductChatDraft] = useState('');
  const [productChatLoading, setProductChatLoading] = useState(false);
  const [productChatSending, setProductChatSending] = useState(false);
  const [adminChatReports, setAdminChatReports] = useState<Array<any>>([]);
  const [adminChatMessages, setAdminChatMessages] = useState<ProductChatMessageView[]>([]);
  const [adminChatSelected, setAdminChatSelected] = useState<number | null>(null);
  const [adminChatBusy, setAdminChatBusy] = useState(false);
  const [ownerChatId, setOwnerChatId] = useState('');
  const [ownerChatReason, setOwnerChatReason] = useState('');
  const [reviewDrafts, setReviewDrafts] = useState<Record<number, {rating:number; comment:string}>>({});
  const [disputeDrafts, setDisputeDrafts] = useState<Record<number, string>>({});
  const [visualTheme, setVisualTheme] = useState<'dark' | 'light' | 'system'>(() => { const saved = localStorage.getItem('nexus_visual_theme'); return saved === 'dark' || saved === 'light' || saved === 'system' ? saved : 'dark'; });
  const [systemPrefersDark, setSystemPrefersDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true);
  // NEXUS uses one restrained turquoise brand accent; theme personalization remains light/dark only.
  const marketAccent = 'cyan' as const;
  const [authIdentities, setAuthIdentities] = useState<AuthIdentity[]>([]);
  const [activeAuthProvider, setActiveAuthProvider] = useState<'google' | 'telegram' | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [autoOnly, setAutoOnly] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [deliveryFilter, setDeliveryFilter] = useState<'all' | 'manual' | 'automatic'>('all');
  const [sellerFilter, setSellerFilter] = useState<'all' | 'official' | 'community'>('all');
  const [currencyFilter, setCurrencyFilter] = useState('all');
  const [minimumPrice, setMinimumPrice] = useState('');
  const [maximumPrice, setMaximumPrice] = useState('');
  const [priceSort, setPriceSort] = useState<'default' | 'asc' | 'desc'>('default');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [tab, setTab] = useState(() => publicMemberIdFromLocation() ? 'public-profile' : 'shop');
  const [shopSection, setShopSection] = useState<'home' | 'market' | 'steam' | 'sellers'>('home');
  const [notice, setNotice] = useState('');
  const [pageMessage, setPageMessage] = useState('');
  const [authToken, setAuthToken] = useState(() => localStorage.getItem('nexus_access_token') || '');
  const [authConfig, setAuthConfig] = useState<{google_client_id?: string | null; telegram_login_enabled?: boolean}>({});
  const [authNonce, setAuthNonce] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [googleReady, setGoogleReady] = useState(false);
  const [googleFallback, setGoogleFallback] = useState(false);
  const [authView, setAuthView] = useState<AuthView>('signin');
  const [needsRegistration, setNeedsRegistration] = useState(false);
  const [needsPublicNickname, setNeedsPublicNickname] = useState(false);
  const [setupToken, setSetupToken] = useState('');
  const [nickname, setNickname] = useState('');
  const [publicNicknameDraft, setPublicNicknameDraft] = useState('');
  const [profileBioDraft, setProfileBioDraft] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginNickname, setLoginNickname] = useState('');
  const [loginMethod, setLoginMethod] = useState<'email' | 'nickname'>('email');
  const [loginPassword, setLoginPassword] = useState('');
  const [twoFactorChallenge, setTwoFactorChallenge] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [email2faEnabled, setEmail2faEnabled] = useState(false);
  const [twoFactorCurrentPassword, setTwoFactorCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recoveryNickname, setRecoveryNickname] = useState('');
  const [recoveryReady, setRecoveryReady] = useState(false);
  const [recoveryProviders, setRecoveryProviders] = useState<string[]>([]);
  const [recoveryMode, setRecoveryMode] = useState<'nickname' | 'password'>('password');
  const [recoveryEmailStep, setRecoveryEmailStep] = useState<'input' | 'verify' | 'accounts' | 'nickname'>('input');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryEmailChallenge, setRecoveryEmailChallenge] = useState('');
  const [recoveryEmailCode, setRecoveryEmailCode] = useState('');
  const [recoveryEmailAccounts, setRecoveryEmailAccounts] = useState<Array<{nickname: string; reset_token?: string}>>([]);
  const [resetToken, setResetToken] = useState('');
  const googleButtonRef = useRef<HTMLDivElement>(null);
  const tabNavigationRef = useRef<{initialized:boolean; currentTab:string; index:number; popstatePending:boolean}>({ initialized:false, currentTab:'shop', index:0, popstatePending:false });

  const [shopName, setShopName] = useState('');
  const [shopDescription, setShopDescription] = useState('');
  const [shopProfileDescription, setShopProfileDescription] = useState('');
  const [shopImagePreview, setShopImagePreview] = useState('');
  const [shopImageSaving, setShopImageSaving] = useState(false);
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [sellerSaving, setSellerSaving] = useState(false);
  const [listingTitle, setListingTitle] = useState('');
  const [listingCategory, setListingCategory] = useState('digital');
  const [listingType, setListingType] = useState('digital_key');
  const [listingDetails, setListingDetails] = useState({platform:'Steam', region:'Global', denomination:'', card_currency:'USD', target_login:'', level:'', notes:''});
  const [listingDescription, setListingDescription] = useState('');
  const [listingExtra, setListingExtra] = useState({
    purchase_conditions: '', delivery_method_details: '', fulfillment_time: '',
    seller_guarantees: '', return_policy: '', additional_instructions: '',
  });
  const [listingPrice, setListingPrice] = useState('');
  const [listingStockQuantity, setListingStockQuantity] = useState('1');
  const [topupCurrencyCode, setTopupCurrencyCode] = useState('RUS');
  const [topupCurrencyCustom, setTopupCurrencyCustom] = useState('');
  const [topupRegionCustom, setTopupRegionCustom] = useState('');
  const [currencyBuyAmount, setCurrencyBuyAmount] = useState('');
  const [currencyBuyLogin, setCurrencyBuyLogin] = useState('');
  const [currencyPayMethod, setCurrencyPayMethod] = useState('card_ru');
  const [usdtRubRate, setUsdtRubRate] = useState<number | null>(null);
  const [usdtRateUpdatedAt, setUsdtRateUpdatedAt] = useState<string | null>(null);
  const [usdtRateLoading, setUsdtRateLoading] = useState(false);
  const [usdtRateError, setUsdtRateError] = useState('');
  useEffect(() => {
    if (currencyPayMethod !== 'usdt') return;
    let cancelled = false;
    setUsdtRateLoading(true);
    setUsdtRateError('');
    fetch(`${API}/api/marketplace/currency-rate?currency=USDT`)
      .then(async response => {
        if (!response.ok) throw new Error('Не удалось получить актуальный курс USDT.');
        return response.json();
      })
      .then(data => {
        const rate = Number(data?.rub_per_unit);
        if (!Number.isFinite(rate) || rate <= 0) throw new Error('Сервер вернул некорректный курс USDT.');
        if (!cancelled) {
          setUsdtRubRate(rate);
          setUsdtRateUpdatedAt(data?.updated_at || null);
        }
      })
      .catch(error => {
        if (!cancelled) {
          setUsdtRubRate(null);
          setUsdtRateError(error instanceof Error ? error.message : 'Ошибка получения курса USDT.');
        }
      })
      .finally(() => { if (!cancelled) setUsdtRateLoading(false); });
    return () => { cancelled = true; };
  }, [currencyPayMethod]);
  const [topupStock, setTopupStock] = useState('1000');
  const [adminRegionCustom, setAdminRegionCustom] = useState('');
  const [topupMinimum, setTopupMinimum] = useState('1');
  const [listingImageUrl, setListingImageUrl] = useState('');
  const [listingCoverDataUrl, setListingCoverDataUrl] = useState('');
  const [listingDelivery, setListingDelivery] = useState('manual');
  const [listingAutoDeliveryItems, setListingAutoDeliveryItems] = useState('');
  const [listingSaving, setListingSaving] = useState(false);
  const [editingProduct, setEditingProduct] = useState<MarketplaceProduct | Product | null>(null);
  const [editProductContext, setEditProductContext] = useState<'seller' | 'admin-marketplace' | 'admin-store'>('seller');
  const [editProductDraft, setEditProductDraft] = useState<SellerProductEditDraft>({
    title: '', category: 'digital', description: '', purchase_conditions: '',
    delivery_method_details: '', fulfillment_time: '', seller_guarantees: '',
    return_policy: '', additional_instructions: '', price: '', currency: 'RUB', delivery_type: 'manual', stock_quantity: '1',
  });
  const [editCoverDataUrl, setEditCoverDataUrl] = useState('');
  const [editCoverRemove, setEditCoverRemove] = useState(false);
  const [editCoverError, setEditCoverError] = useState('');
  const [editProductSaving, setEditProductSaving] = useState(false);

  const [adminTitle, setAdminTitle] = useState('');
  const [adminCategory, setAdminCategory] = useState('digital');
  const [adminProductType, setAdminProductType] = useState('digital_key');
  const [adminProductDetails, setAdminProductDetails] = useState({platform:'Steam', region:'Global', denomination:'', card_currency:'USD', target_login:'', level:'', notes:''});

  // Gift-card currency follows the selected region, while preserving a valid manual choice.
  useEffect(() => {
    if (listingType !== 'gift_card') return;
    const allowed = giftCardCurrenciesForRegion(listingDetails.region);
    if (!allowed.includes(listingDetails.card_currency)) {
      setListingDetails(current => ({ ...current, card_currency: defaultGiftCardCurrency(current.region) }));
    }
  }, [listingType, listingDetails.region, listingDetails.card_currency]);

  useEffect(() => {
    if (adminProductType !== 'gift_card') return;
    const allowed = giftCardCurrenciesForRegion(adminProductDetails.region);
    if (!allowed.includes(adminProductDetails.card_currency)) {
      setAdminProductDetails(current => ({ ...current, card_currency: defaultGiftCardCurrency(current.region) }));
    }
  }, [adminProductType, adminProductDetails.region, adminProductDetails.card_currency]);
  const [adminDescription, setAdminDescription] = useState('');
  const [adminPrice, setAdminPrice] = useState('');
  const [adminCurrency, setAdminCurrency] = useState('RUB');
  const [adminImageUrl, setAdminImageUrl] = useState('');
  const [adminImageDataUrl, setAdminImageDataUrl] = useState('');
  const [adminDelivery, setAdminDelivery] = useState('manual');
  const [adminStockQuantity, setAdminStockQuantity] = useState('1');
  const [adminListingExtra, setAdminListingExtra] = useState({ purchase_conditions: '', delivery_method_details: '', fulfillment_time: '', seller_guarantees: '', return_policy: '', additional_instructions: '' });
  const [adminSaving, setAdminSaving] = useState(false);

  const initData = window.Telegram?.WebApp?.initData || '';
  const hasSession = Boolean(initData || authToken);
  const accountReady = hasSession && !needsRegistration && !needsPublicNickname;
  const isGoogleConnected = authIdentities.some(item => item.provider === 'google') || activeAuthProvider === 'google';
  const isTelegramConnected = authIdentities.some(item => item.provider === 'telegram') || activeAuthProvider === 'telegram';

  useEffect(() => {
    if (!editingProduct) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !editProductSaving) setEditingProduct(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [editingProduct, editProductSaving]);

  const resolvedTheme: 'dark' | 'light' = visualTheme === 'system' ? (systemPrefersDark ? 'dark' : 'light') : visualTheme;

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!media) return;
    const update = () => setSystemPrefersDark(media.matches);
    update();
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.nexusTheme = resolvedTheme;
    document.documentElement.dataset.nexusAccent = marketAccent;
    localStorage.setItem('nexus_visual_theme', visualTheme);
  }, [resolvedTheme, visualTheme, marketAccent]);

  // Public member profiles use a dedicated, shareable /profile/<telegram-id> route.
  useEffect(() => {
    if (!publicMemberRouteId) return;
    let cancelled = false;
    if (!/^[1-9]\d{0,19}$/.test(publicMemberRouteId)) {
      setPublicMemberError('Ссылка на профиль содержит некорректный идентификатор.');
      setPublicMemberLoading(false);
      setSelectedPublicMember(null);
      return;
    }
    setPublicMemberLoading(true);
    setPublicMemberError('');
    setSelectedPublicMember(null);
    apiRequest(`/api/users/${encodeURIComponent(publicMemberRouteId)}/public`, '')
      .then(profile => { if (!cancelled) setSelectedPublicMember(profile as PublicMemberProfile); })
      .catch(error => { if (!cancelled) setPublicMemberError((error as Error).message || 'Не удалось загрузить публичный профиль.'); })
      .finally(() => { if (!cancelled) setPublicMemberLoading(false); });
    return () => { cancelled = true; };
  }, [publicMemberRouteId]);

  useEffect(() => {
    const syncPublicMemberRoute = () => {
      const memberId = publicMemberIdFromLocation();
      if (memberId) {
        setPublicMemberRouteId(memberId);
        setTab('public-profile');
        window.scrollTo({ top: 0, behavior: 'auto' });
      } else {
        setPublicMemberRouteId('');
        setSelectedPublicMember(null);
        setPublicMemberLoading(false);
        setPublicMemberError('');
        setTab(current => current === 'public-profile' ? publicMemberReturnTab : current);
      }
    };
    window.addEventListener('popstate', syncPublicMemberRoute);
    return () => window.removeEventListener('popstate', syncPublicMemberRoute);
  }, [publicMemberReturnTab]);

  useEffect(() => {
    // Public profiles have their own shareable route. Restore the previous app URL
    // when the user chooses another section, rather than leaving a stale profile URL.
    if (tab === 'public-profile') return;
    const isMemberPath = /^\/profile\/[1-9]\d{0,19}\/?$/.test(window.location.pathname);
    const url = new URL(window.location.href);
    if (!isMemberPath && !url.searchParams.has('member')) return;
    url.searchParams.delete('member');
    const destination = publicMemberReturnUrl || '/';
    window.history.replaceState({}, '', destination);
    setPublicMemberRouteId('');
    setSelectedPublicMember(null);
  }, [tab, publicMemberReturnUrl]);

  useEffect(() => {
    if (!accountReady) return;
    let cancelled = false;
    Promise.all([
      apiRequest('/api/deals', initData),
      apiRequest('/api/me/favorites', initData),
      apiRequest('/api/me/notifications', initData),
      apiRequest('/api/me/following', initData),
    ]).then(([deals, saved, notificationData, following]) => {
      if (cancelled) return;
      setMyDeals(deals || []);
      setFavorites((saved || []).map((p: any) => ({...p, source: p.source || 'marketplace'})));
      setFavoriteKeys((saved || []).map((p: any) => `${p.source || 'marketplace'}-${p.id}`));
      setNotifications(notificationData?.items || []);
      setFollowingShops(following || []);
      setFollowingIds((following || []).map((shop: FollowedShopView) => shop.seller_id));
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [accountReady, initData, authToken]);

  useEffect(() => {
    if (!accountReady || tab !== 'profile') return;
    let cancelled = false;
    apiRequest('/api/experience/me', initData)
      .then((data: ExperienceView) => { if (!cancelled) setExperienceData(data); })
      .catch(() => { if (!cancelled) setExperienceData(null); });
    return () => { cancelled = true; };
  }, [accountReady, tab, initData, authToken]);

  useEffect(() => {
    if (!accountReady || tab !== 'seller' || currentUser?.seller?.status !== 'approved') return;
    let cancelled = false;
    setSellerAnalyticsLoading(true);
    apiRequest(`/api/seller/analytics?days=${sellerAnalyticsDays}`, initData)
      .then(analytics => { if (!cancelled) setSellerAnalytics(analytics); })
      .catch(error => { if (!cancelled) setPageMessage(error instanceof Error ? error.message : 'Не удалось загрузить аналитику продавца.'); })
      .finally(() => { if (!cancelled) setSellerAnalyticsLoading(false); });
    return () => { cancelled = true; };
  }, [accountReady, tab, currentUser?.seller?.status, sellerAnalyticsDays, initData, authToken]);

  useEffect(() => {
    let cancelled = false;
    apiRequest('/api/steam/topups/catalog', '').then((data:SteamCatalogView) => {
      if (!cancelled) { setSteamCatalog(data); if (!steamRegion && data.supported_regions?.length) setSteamRegion(data.supported_regions[0]); }
    }).catch(() => { if (!cancelled) setSteamCatalog({supplier_ready:false,supported_regions:[],currency:'RUB',message:'Для расчёта и исполнения Steam-заказов требуется API-контракт поставщика.'}); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    apiRequest('/api/official-store', '').then((profile: NexusOfficialStoreProfile) => {
      if (!cancelled) setOfficialStoreProfile({ shop_name: profile.shop_name || 'NEXUS Store', description: profile.description || '', shop_image_url: profile.shop_image_url || '', updated_at: profile.updated_at || null });
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const callbackToken = hash.get('auth_token');
    const setup = hash.get('setup_token');
    const setupProvider = hash.get('setup_provider');
    const reset = hash.get('reset_token');
    const callbackError = hash.get('auth_error');
    if (callbackToken) {
      localStorage.setItem('nexus_access_token', callbackToken);
      setAuthToken(callbackToken);
    }
    if (setup) {
      setSetupToken(setup);
      setNeedsRegistration(true);
      setActiveAuthProvider(setupProvider === 'google' || setupProvider === 'telegram' ? setupProvider : null);
      setAuthView('complete');
    }
    if (reset) {
      setResetToken(reset);
      setAuthView('reset');
    }
    if (callbackError) setPageMessage(callbackError);
    if (callbackToken || setup || reset || callbackError) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    let cancelled = false;
    fetch(`${API}/api/auth/config`).then(r => r.json()).then(config => { if (!cancelled) setAuthConfig(config); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  // Keep every in-app page transition in the browser history so Back returns
  // to the actual previous screen instead of always forcing the marketplace catalog.
  useEffect(() => {
    const navigation = tabNavigationRef.current;
    if (!navigation.initialized) {
      navigation.initialized = true;
      navigation.currentTab = tab;
      navigation.index = 0;
      const existingState = window.history.state && typeof window.history.state === 'object' ? window.history.state : {};
      window.history.replaceState({ ...existingState, nexusAppNavigation:true, nexusTab:tab, nexusIndex:0 }, '', window.location.href);
      return;
    }
    if (navigation.popstatePending) {
      navigation.popstatePending = false;
      navigation.currentTab = tab;
      return;
    }
    if (navigation.currentTab !== tab) {
      const nextIndex = navigation.index + 1;
      window.history.pushState({ nexusAppNavigation:true, nexusTab:tab, nexusIndex:nextIndex }, '', window.location.href);
      navigation.currentTab = tab;
      navigation.index = nextIndex;
    }
  }, [tab]);

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      const navigation = tabNavigationRef.current;
      const state = event.state;
      if (state?.nexusAppNavigation && typeof state.nexusTab === 'string') {
        navigation.popstatePending = true;
        navigation.currentTab = state.nexusTab;
        navigation.index = Number.isInteger(state.nexusIndex) ? Math.max(0, state.nexusIndex) : Math.max(0, navigation.index - 1);
        setTab(state.nexusTab);
        setPageMessage('');
      } else if (navigation.currentTab !== 'shop') {
        navigation.popstatePending = true;
        navigation.currentTab = 'shop';
        navigation.index = 0;
        window.history.replaceState({ nexusAppNavigation:true, nexusTab:'shop', nexusIndex:0 }, '', window.location.href);
        setTab('shop');
        setPageMessage('');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const goBackToPreviousPage = () => {
    const navigation = tabNavigationRef.current;
    if (navigation.initialized && navigation.index > 0 && window.history.state?.nexusAppNavigation) {
      window.history.back();
    } else if (navigation.currentTab !== 'shop') {
      setTab('shop');
      setPageMessage('');
    }
  };

  useEffect(() => {
    const needsGoogleSigninNonce = authView === 'signin' && !hasSession;
    const needsGoogleRecoveryNonce = authView === 'forgot' && recoveryReady && recoveryProviders.includes('google');
    const needsGoogleLinkNonce = hasSession && !needsRegistration && tab === 'profile' && !isGoogleConnected;
    if (!authConfig.google_client_id || authNonce || !(needsGoogleSigninNonce || needsGoogleRecoveryNonce || needsGoogleLinkNonce)) return;
    let cancelled = false;
    const query = needsGoogleRecoveryNonce
      ? `?purpose=recovery&nickname=${encodeURIComponent(recoveryNickname.trim())}`
      : needsGoogleLinkNonce ? '?purpose=link' : '?purpose=login';
    apiRequest(`/api/auth/google/nonce${query}`, initData, {})
      .then(result => { if (!cancelled) setAuthNonce(result.nonce || ''); })
      .catch(error => { if (!cancelled) setPageMessage(error instanceof Error ? error.message : 'Не удалось подготовить безопасный вход Google.'); });
    return () => { cancelled = true; };
  }, [authConfig.google_client_id, authNonce, authView, recoveryReady, recoveryProviders, recoveryNickname, hasSession, needsRegistration, tab, isGoogleConnected, initData]);

  useEffect(() => {
    if (!authConfig.google_client_id || !authNonce) return;
    const initialize = () => {
      const googleId = window.google?.accounts?.id;
      if (!googleId) return;
      googleId.initialize({ client_id: authConfig.google_client_id, nonce: authNonce, callback: async (response: {credential?: string}) => {
        if (!response.credential) return;
        setAuthNonce('');
        setGoogleReady(false);
        setGoogleFallback(false);
        setAuthBusy(true);
        try {
          if (authView === 'forgot' && recoveryReady) {
            const result = await apiRequest('/api/auth/password/reset/google', '', {
              method: 'POST', body: JSON.stringify({ credential: response.credential, nonce: authNonce, nickname: recoveryNickname.trim() }),
            });
            setResetToken(result.reset_token);
            setAuthView('reset');
            setPageMessage('Google подтверждён. Теперь задай новый пароль.');
            return;
          }
          if (hasSession && !needsRegistration) {
            await apiRequest('/api/auth/google/link', initData, {method:'POST', body:JSON.stringify({credential:response.credential, nonce:authNonce})});
            const account = await apiRequest('/api/auth/me', initData);
            setAuthIdentities(account.identities || []);
            setActiveAuthProvider(account.auth_provider === 'google' || account.auth_provider === 'telegram' ? account.auth_provider : null);
            setPageMessage('Google успешно привязан к этому профилю.');
            return;
          }
          const result = await apiRequest('/api/auth/google', '', {method:'POST', body:JSON.stringify({credential:response.credential, nonce:authNonce})});
          if (result.registration_required) {
            setSetupToken(result.registration_token);
            setActiveAuthProvider('google');
            setNeedsRegistration(true);
            setAuthView('complete');
            setPageMessage('Google подтверждён. Заверши создание NEXUS ID.');
          } else if (result.access_token) {
            localStorage.setItem('nexus_access_token', result.access_token);
            setAuthToken(result.access_token);
            window.location.reload();
          }
        } catch (error) {
          setPageMessage(error instanceof Error ? error.message : 'Ошибка авторизации Google.');
        } finally {
          setAuthBusy(false);
        }
      }});
      setGoogleReady(true);
    };
    if (window.google?.accounts?.id) initialize();
    else {
      const script = document.querySelector<HTMLScriptElement>('script[data-google-identity]') || document.createElement('script');
      if (!script.dataset.googleIdentity) { script.src='https://accounts.google.com/gsi/client'; script.async=true; script.defer=true; script.dataset.googleIdentity='true'; document.head.appendChild(script); }
      script.addEventListener('load', initialize, {once:true});
    }
  }, [authConfig.google_client_id, authNonce, authView, recoveryReady, recoveryNickname, hasSession, needsRegistration, initData, tab, isGoogleConnected]);

  useEffect(() => {
    if (!googleFallback || !googleReady || !googleButtonRef.current || !window.google?.accounts?.id) return;
    const width = Math.max(200, Math.min(320, googleButtonRef.current.clientWidth - 10));
    window.google.accounts.id.renderButton(googleButtonRef.current, {
      theme: 'filled_black', size: 'large', shape: 'rectangular',
      text: (hasSession && !needsRegistration) ? 'continue_with' : 'signin_with',
      logo_alignment: 'left', width,
    });
  }, [googleFallback, googleReady, hasSession, needsRegistration]);

  useEffect(() => {
    const tg = window.Telegram?.WebApp;
    tg?.ready();
    tg?.expand();

    let cancelled = false;
    const load = async () => {
      try {
        const [publicStore, publicMarketplace] = await Promise.all([
          fetch(`${API}/api/products`),
          fetch(`${API}/api/marketplace/products`),
        ]);
        if (publicStore.ok) {
          const data = await publicStore.json();
          if (!cancelled) setStoreProducts(data.map((p: any) => ({ ...p, source: 'store' })));
        }
        if (publicMarketplace.ok) {
          const data = await publicMarketplace.json();
          if (!cancelled) setMarketplaceProducts(data);
        }
      } catch {
        if (!cancelled) setPageMessage('Не удалось загрузить каталог. Попробуй обновить магазин.');
      }

      if (!initData && !authToken) return;
      try {
        const me: CurrentUser = await apiRequest('/api/me', initData);
        if (cancelled) return;
        try {
          const account = await apiRequest('/api/auth/me', initData);
          if (cancelled) return;
          setAuthIdentities(account.identities || []);
          setEmail2faEnabled(Boolean(account.email_2fa_enabled));
          setActiveAuthProvider(account.auth_provider === 'google' || account.auth_provider === 'telegram' ? account.auth_provider : null);
          if (account.registration_required) {
            setSetupToken(account.registration_token);
            setNeedsRegistration(true);
            setNeedsPublicNickname(false);
            setAuthView('complete');
            setCurrentUser(null);
            return;
          }
          setNeedsRegistration(false);
          setNeedsPublicNickname(Boolean(account.public_nickname_required || me.public_nickname_required));
        } catch { /* Keep the migration gate from /api/me when identity metadata is unavailable. */
          setNeedsPublicNickname(Boolean(me.public_nickname_required));
        }
        if (!cancelled) {
          setCurrentUser(me);
          setPublicNicknameDraft(me.public_nickname || '');
          setProfileBioDraft(me.bio || '');
          setNeedsPublicNickname(Boolean(me.public_nickname_required));
          setShopProfileDescription(me.seller?.description || '');
        }
        if (me.seller?.status === 'approved') {
          const ownProducts = await apiRequest('/api/seller/products', initData);
          if (!cancelled) setSellerProducts(ownProducts);
        }
      } catch (error) {
        // Expired/revoked browser sessions must return to the sign-in screen.
        const status = (error as Error & {status?: number})?.status;
        if (!initData && authToken && status === 401) {
          localStorage.removeItem('nexus_access_token');
          setAuthToken('');
          setCurrentUser(null);
          setAuthIdentities([]);
          setNeedsRegistration(false);
          setNeedsPublicNickname(false);
          setAuthView('signin');
        }
        // The Mini App may also be opened outside Telegram during local preview.
      }

      try {
        const adminAccess = await apiRequest('/api/admin/me', initData);
        if (cancelled) return;
        setIsAdmin(true);
        setIsOwner(Boolean(adminAccess.is_owner));
        if (adminAccess.is_owner) {
          const moderators = await apiRequest('/api/owner/moderators', initData);
          if (!cancelled) setModeratorAccounts(moderators || []);
        } else {
          setModeratorAccounts([]);
        }
        const [allStore, allMarketplace, sellers, users, auditRows, allSellers] = await Promise.all([
          apiRequest('/api/admin/products', initData),
          apiRequest('/api/admin/marketplace/products', initData),
          apiRequest('/api/admin/sellers?status=pending', initData),
          apiRequest('/api/admin/users', initData),
          apiRequest('/api/admin/audit?limit=100', initData),
          apiRequest('/api/admin/sellers', initData),
        ]);
        if (!cancelled) {
          setStoreProducts(allStore.map((p: any) => ({ ...p, source: 'store' })));
          setAdminMarketplaceProducts(allMarketplace);
          setSellerApplications(sellers);
          setAdminUsers(users);
          setAdminSellerProfiles(allSellers || []);
          setAdminAudit(auditRows || []);
        }
      } catch {
        if (!cancelled) {
          setIsAdmin(false);
          setIsOwner(false);
          setModeratorAccounts([]);
        }
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [initData, authToken]);

  useEffect(() => {
    if (tab !== 'shop') return;
    let cancelled = false;
    const refreshRanking = async () => {
      try {
        const data:any = await apiRequest('/api/sellers/ranking', '');
        const items = Array.isArray(data?.items) ? data.items : [];
        const normalized = items.map((shop:any) => ({
          ...shop,
          rating: typeof shop.rating === 'number' ? shop.rating : null,
          review_count: Number(shop.review_count) || 0,
        }));
        if (!cancelled) setSellerRanking(normalized);
      } catch {
        if (!cancelled) setSellerRanking([]);
      }
    };
    void refreshRanking();
    const timer = window.setInterval(() => void refreshRanking(), 30_000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [tab]);

  useEffect(() => {
    if (!accountReady) { setProductConversations([]); return; }
    let cancelled = false;
    const refresh = async () => {
      try {
        const rows = await apiRequest('/api/me/conversations', initData);
        if (!cancelled) setProductConversations(rows || []);
      } catch (error) {
        if (!cancelled && tab === 'messages') setPageMessage(error instanceof Error ? error.message : 'Не удалось загрузить чаты.');
      }
    };
    void refresh();
    const timer = tab === 'messages' ? undefined : window.setInterval(() => void refresh(), 15000);
    return () => { cancelled = true; if (timer !== undefined) window.clearInterval(timer); };
  }, [tab, accountReady, initData, authToken]);

  useEffect(() => {
    if (tab !== 'messages' || activeConversationId || !accountReady) return;
    let cancelled = false;
    const refreshInbox = async () => {
      try {
        const rows = await apiRequest('/api/me/conversations', initData);
        if (!cancelled) setProductConversations(rows || []);
      } catch {
        // Keep the current inbox visible during transient network errors.
      }
    };
    void refreshInbox();
    const timer = window.setInterval(() => void refreshInbox(), 8000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [tab, activeConversationId, accountReady, initData, authToken]);

  useEffect(() => {
    if (tab !== 'messages' || !activeConversationId || !accountReady) return;
    let cancelled = false;
    const timer = window.setInterval(async () => {
      try {
        const messages = await apiRequest(`/api/conversations/${activeConversationId}/messages`, initData);
        const conversations = await apiRequest('/api/me/conversations', initData);
        if (!cancelled) {
          setProductChatMessages(messages || []);
          setProductConversations(conversations || []);
        }
      } catch {
        // Keep the current thread visible if a transient refresh fails.
      }
    }, 8000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [tab, activeConversationId, accountReady, initData, authToken]);

  useEffect(() => {
    if (tab !== 'admin' || !isOwner || adminPanelTab !== 'revenue') return;
    let cancelled = false;
    Promise.all([apiRequest('/api/admin/commissions', initData), apiRequest('/api/admin/promo-codes', initData)])
      .then(([commissionData, codes]) => { if (!cancelled) { setCommissionDashboard(commissionData); setCommissionDealDraft(String(commissionData.deal_percent)); setCommissionSteamDraft(String(commissionData.steam_percent)); setPromoCodes(codes || []); } })
      .catch(error => { if (!cancelled) setPageMessage((error as Error).message); });
    return () => { cancelled = true; };
  }, [tab, isOwner, adminPanelTab, initData, authToken]);

  useEffect(() => {
    if (tab !== 'admin' || !isAdmin) return;
    let cancelled = false;
    apiRequest('/api/admin/conversations/reports', initData)
      .then(rows => { if (!cancelled) setAdminChatReports(rows || []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [tab, isAdmin, initData, authToken]);

  const catalog = useMemo<Product[]>(() => [
    ...marketplaceProducts.filter(p => p.active && p.moderation_status === 'approved').map(p => ({ ...p, source: 'marketplace' as const })),
    ...storeProducts.filter(p => p.active),
  ], [marketplaceProducts, storeProducts]);

  const catalogCurrencies = useMemo(() => Array.from(new Set(catalog.map(product => product.currency))).sort(), [catalog]);
  const activeAdvancedFilterCount = [
    deliveryFilter !== 'all', sellerFilter !== 'all', currencyFilter !== 'all',
    minimumPrice.trim() !== '', maximumPrice.trim() !== '', priceSort !== 'default',
  ].filter(Boolean).length;
  const visible = useMemo(() => {
    const minMinor = minimumPrice.trim() ? Math.max(0, Math.round(Number(minimumPrice.replace(',', '.')) * 100)) : null;
    const maxMinor = maximumPrice.trim() ? Math.max(0, Math.round(Number(maximumPrice.replace(',', '.')) * 100)) : null;
    const minValid = minMinor === null || Number.isFinite(minMinor);
    const maxValid = maxMinor === null || Number.isFinite(maxMinor);
    const results = catalog.filter(p => {
      const searchTerm = search.trim().toLowerCase();
      const searchHaystack = `${p.title} ${p.seller_shop_name || ''} ${p.description || ''} ${p.product_type || ''} ${p.product_details || ''}`.toLowerCase();
      const searchKey = searchTerm.replace(/[\s_-]+/g, '');
      const searchTerms = catalogSearchAliases[searchKey] || [searchTerm];
      const textMatches = !searchTerm || searchTerms.some(term => searchHaystack.includes(term));
      const priceCurrencyMatches = currencyFilter === 'all' || p.currency === currencyFilter;
      const priceRangeCanApply = currencyFilter !== 'all' || (minMinor === null && maxMinor === null);
      const minMatches = minMinor === null || !minValid || p.price_minor >= minMinor;
      const maxMatches = maxMinor === null || !maxValid || p.price_minor <= maxMinor;
      return matchesMarketCategory(p, category) &&
        (!autoOnly || p.delivery_type === 'automatic') &&
        (deliveryFilter === 'all' || p.delivery_type === deliveryFilter) &&
        (sellerFilter === 'all' || (sellerFilter === 'official' ? p.source === 'store' : p.source === 'marketplace')) &&
        priceCurrencyMatches && priceRangeCanApply && minMatches && maxMatches && textMatches;
    });
    if (priceSort !== 'default') {
      results.sort((a, b) => {
        // Currency groups remain separate: RUB prices are never compared with EUR/USD values.
        const currencyOrder = a.currency.localeCompare(b.currency);
        if (currencyOrder !== 0) return currencyOrder;
        return priceSort === 'asc' ? a.price_minor - b.price_minor : b.price_minor - a.price_minor;
      });
    }
    return results;
  }, [catalog, category, search, autoOnly, deliveryFilter, sellerFilter, currencyFilter, minimumPrice, maximumPrice, priceSort]);
  const resetCatalogFilters = () => {
    setCategory('all'); setSearch(''); setAutoOnly(false); setDeliveryFilter('all');
    setSellerFilter('all'); setCurrencyFilter('all'); setMinimumPrice(''); setMaximumPrice(''); setPriceSort('default');
  };
  const scrollToLandingSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const chooseLandingCategory = (nextCategory: string, query = '') => {
    setTab('shop');
    setShopSection('market');
    setCategory(nextCategory);
    setSearch(query);
    setAutoOnly(false);
    setDeliveryFilter('all');
    setSellerFilter('all');
    setCurrencyFilter('all');
    setMinimumPrice('');
    setMaximumPrice('');
    setPriceSort('default');
    setFiltersOpen(false);
    window.setTimeout(() => scrollToLandingSection('market-catalog'), 60);
  };
  useEffect(() => {
    if (tab !== 'shop' || shopSection !== 'steam') {
      setSteamPanelOpen(false);
    }
  }, [tab, shopSection]);

  useEffect(() => {
    if (!steamPanelOpen) return;
    const frame = window.requestAnimationFrame(() => scrollToLandingSection('steam-topup-form'));
    return () => window.cancelAnimationFrame(frame);
  }, [steamPanelOpen]);
  const cartItems = catalog.filter(p => (cart[`${p.source}-${p.id}`] || 0) > 0);
  // Clamp saved basket quantities to the latest API inventory. If the seller or NEXUS Official
  // changes stock while a product is in the buyer's cart, stale quantities are reduced safely.
  useEffect(() => {
    const stockByKey = new Map<string, number>();
    for (const product of storeProducts) {
      stockByKey.set(`store-${product.id}`, productAvailableStock(product));
    }
    for (const product of marketplaceProducts) {
      stockByKey.set(`marketplace-${product.id}`, productAvailableStock(product));
    }
    if (stockByKey.size === 0) return;
    setCart(current => {
      let changed = false;
      const next = { ...current };
      for (const [key, stock] of stockByKey) {
        const quantity = next[key] || 0;
        if (quantity > stock) {
          if (stock > 0) next[key] = stock;
          else delete next[key];
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [storeProducts, marketplaceProducts]);

  const count = Object.values(cart).reduce((sum, value) => sum + value, 0);
  const totalsByCurrency = cartItems.reduce<Record<string, number>>((totals, product) => {
    totals[product.currency] = (totals[product.currency] || 0) +
      (cart[`${product.source}-${product.id}`] || 0) * product.price_minor;
    return totals;
  }, {});
  const initRequired = () => {
    if (!hasSession || needsRegistration) {
      setPageMessage('Сначала заверши создание NEXUS ID через Google или Telegram.');
      return false;
    }
    if (needsPublicNickname) {
      setPageMessage('Сначала создай обязательный публичный ник — он будет отображаться другим пользователям.');
      return false;
    }
    return true;
  };

  const add = (product: Product) => {
    if (!accountReady) {
      setPageMessage('Чтобы добавлять товары в корзину, сначала войди или зарегистрируй NEXUS ID.');
      setTab('profile');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const key = `${product.source}-${product.id}`;
    const available = productAvailableStock(product);
    const currentQuantity = cart[key] || 0;
    if (available < 1) {
      setPageMessage('Товар закончился. Продавец должен пополнить остаток.');
      return;
    }
    if (currentQuantity >= available) {
      setPageMessage(`В корзине уже максимальное доступное количество: ${available} шт.`);
      return;
    }
    setPageMessage('');
    setCart(current => ({ ...current, [key]: (current[key] || 0) + 1 }));
  };
  const remove = (product: Product) => {
    const key = `${product.source}-${product.id}`;
    setCart(current => ({ ...current, [key]: Math.max(0, (current[key] || 0) - 1) }));
  };
  // Card button is a true toggle: clicking an already-added product removes its whole cart line.
  const toggleCartProduct = (product: Product) => {
    const key = `${product.source}-${product.id}`;
    if ((cart[key] || 0) > 0) {
      setCart(current => {
        const next = { ...current };
        delete next[key];
        return next;
      });
      setPageMessage('Товар удалён из корзины.');
      return;
    }
    add(product);
  };
  const checkout = () => { if (!count) return; if (!accountReady) { setPageMessage('Для оформления заказа войди или зарегистрируй NEXUS ID.'); setTab('profile'); window.scrollTo({top:0,behavior:'smooth'}); return; } setNotice(''); setTab('checkout'); window.scrollTo({top:0,behavior:'smooth'}); };
  const refreshFollowing = async () => {
    if (!accountReady) return;
    try {
      const rows = await apiRequest('/api/me/following', initData);
      setFollowingShops(rows || []);
      setFollowingIds((rows || []).map((shop: FollowedShopView) => shop.seller_id));
    } catch (error) { setPageMessage((error as Error).message); }
  };
  const toggleShopSubscription = async () => {
    if (!selectedSellerProfile || !initRequired() || subscriptionBusy) return;
    const id = selectedSellerProfile.id;
    const subscribed = followingIds.includes(id);
    setSubscriptionBusy(true);
    try {
      const result = await apiRequest(`/api/seller-profiles/${id}/subscribe`, initData, {method: subscribed ? 'DELETE' : 'POST'});
      setFollowingIds(current => subscribed ? current.filter(value => value !== id) : [...current, id]);
      setSelectedSellerProfile(current => current ? {...current, follower_count: result.follower_count} : current);
      await refreshFollowing();
    } catch (error) { setPageMessage((error as Error).message); }
    finally { setSubscriptionBusy(false); }
  };
  const saveCommissionRates = async () => {
    const deal = Number(commissionDealDraft), steam = Number(commissionSteamDraft);
    if (!Number.isFinite(deal) || !Number.isFinite(steam) || deal < 0 || deal > 100 || steam < 0 || steam > 100) { setPageMessage('Комиссия должна быть от 0 до 100%.'); return; }
    setCommissionSaving(true);
    try {
      const result = await apiRequest('/api/admin/commissions', initData, {method:'PUT',body:JSON.stringify({deal_percent:deal,steam_percent:steam})});
      setCommissionDashboard(current => current ? {...current,deal_percent:result.deal_percent,steam_percent:result.steam_percent} : current);
      setPageMessage('Комиссии NEXUSPLAY сохранены. Новые сделки будут использовать новые ставки.');
    } catch (error) { setPageMessage((error as Error).message); }
    finally { setCommissionSaving(false); }
  };

  const createPromoCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isOwner || !initRequired()) return;
    setPromoSaving(true);
    try {
      const payload: any = {code:promoDraft.code.trim().toUpperCase(), discount_percent:Number(promoDraft.discount_percent), max_uses:promoDraft.max_uses ? Number(promoDraft.max_uses) : null};
      if (promoDraft.expires_at) payload.expires_at = new Date(promoDraft.expires_at).toISOString();
      const created = await apiRequest('/api/admin/promo-codes', initData, {method:'POST', body:JSON.stringify(payload)});
      setPromoCodes(current => [created, ...current]);
      setPromoDraft({code:'', discount_percent:'10', max_uses:'', expires_at:''});
      setPageMessage('Общий промокод NEXUSPLAY создан.');
    } catch (error) { setPageMessage((error as Error).message); }
    finally { setPromoSaving(false); }
  };
  const disablePromoCode = async (promoId:number) => {
    try { await apiRequest(`/api/admin/promo-codes/${promoId}`, initData, {method:'DELETE'});
      setPromoCodes(current => current.map(code => code.id === promoId ? {...code, is_active:false} : code));
    } catch (error) { setPageMessage((error as Error).message); }
  };
  const quoteSteamTopup = async () => {
    if (!initRequired()) return;
    setSteamBusy(true); setSteamQuote(null); setSteamOrderMessage('');
    try {
      const result = await apiRequest('/api/steam/topups/quote', initData, {method:'POST', body:JSON.stringify({steam_login:steamLogin.trim(),region:steamRegion,amount_minor:Math.round(Number(steamAmount.replace(',','.'))*100),promo_code:steamPromoCode.trim().toUpperCase()})});
      setSteamQuote(result);
    } catch (error) { setPageMessage((error as Error).message); }
    finally { setSteamBusy(false); }
  };
  const createSteamTopupOrder = async () => {
    if (!steamQuote || !initRequired()) return;
    setSteamBusy(true);
    try {
      const result = await apiRequest('/api/steam/topups/orders', initData, {method:'POST',body:JSON.stringify({steam_login:steamLogin.trim(),region:steamRegion,amount_minor:steamQuote.amount_minor,quote_id:steamQuote.quote_id,promo_code:steamPromoCode.trim().toUpperCase(),quoted_total_minor:steamQuote.total_minor,quoted_commission_minor:steamQuote.commission_minor})});
      setSteamOrderMessage(`Заказ #${result.id} создан. ${result.message}`);
      setSteamQuote(null);
    } catch (error) { setPageMessage((error as Error).message); }
    finally { setSteamBusy(false); }
  };

  const quoteCartPromo = async () => {
    if (!initRequired()) return;
    const items = cartItems.map(product => ({source:product.source, product_id:product.id, quantity:cart[`${product.source}-${product.id}`] || 0}));
    if (!items.length || items.some(item => item.quantity < 1)) { setPageMessage('Для промокода добавь хотя бы один товар в корзину.'); return; }
    setPromoQuoteBusy(true);
    try {
      const quote = await apiRequest('/api/promo-codes/quote', initData, {method:'POST', body:JSON.stringify({code:promoCodeInput.trim().toUpperCase(), items})});
      setPromoQuote(quote);
    } catch (error) { setPromoQuote(null); setPageMessage((error as Error).message); }
    finally { setPromoQuoteBusy(false); }
  };
  const toggleFavorite = async (product: Product) => {
    if (!initRequired()) return;
    const key = `${product.source}-${product.id}`;
    try {
      if (favoriteKeys.includes(key)) {
        await apiRequest(`/api/me/favorites/${product.source}/${product.id}`, initData, {method:'DELETE'});
        setFavoriteKeys(items => items.filter(item => item !== key));
        setFavorites(items => items.filter(item => `${item.source}-${item.id}` !== key));
      } else {
        await apiRequest('/api/me/favorites', initData, {method:'POST', body:JSON.stringify({source:product.source, product_id:product.id})});
        setFavoriteKeys(items => [...items, key]);
        setFavorites(items => [...items, product]);
      }
    } catch (error) { setPageMessage((error as Error).message); }
  };
  const refreshDeals = async () => {
    try { setMyDeals(await apiRequest('/api/deals', initData)); }
    catch (error) { setPageMessage((error as Error).message); }
  };
  const dealAction = async (id:number, action:'deliver'|'confirm'|'dispute') => {
    try {
      if (action === 'dispute') {
        const reason = (disputeDrafts[id] || '').trim();
        if (!reason) { setPageMessage('Опиши причину спора.'); return; }
        await apiRequest(`/api/deals/${id}/dispute?reason=${encodeURIComponent(reason)}`, initData, {method:'POST'});
      } else await apiRequest(`/api/deals/${id}/${action}`, initData, {method:'POST'});
      await refreshDeals();
      const notif = await apiRequest('/api/me/notifications', initData);
      setNotifications(notif.items || []);
      setPageMessage('Статус сделки обновлён.');
    } catch (error) { setPageMessage((error as Error).message); }
  };
  const submitDealReview = async (id:number) => {
    const draft = reviewDrafts[id] || {rating:5, comment:''};
    try {
      await apiRequest(`/api/deals/${id}/review`, initData, {method:'POST', body:JSON.stringify(draft)});
      setPageMessage('Спасибо! Отзыв опубликован.');
      await refreshDeals();
    } catch (error) { setPageMessage((error as Error).message); }
  };
  const markNotificationRead = async (id:number) => {
    try {
      await apiRequest(`/api/me/notifications/${id}/read`, initData, {method:'POST'});
      setNotifications(items => items.map(n => n.id === id ? {...n, read_at:new Date().toISOString()} : n));
    } catch (error) { setPageMessage((error as Error).message); }
  };

  const markAllNotificationsRead = async () => {
    try {
      await apiRequest('/api/me/notifications/read-all', initData, {method:'POST'});
      const stamp = new Date().toISOString();
      setNotifications(items => items.map(item => item.read_at ? item : {...item, read_at:stamp}));
      setPageMessage('Все уведомления отмечены прочитанными.');
    } catch (error) { setPageMessage((error as Error).message); }
  };

  const createSafeDealFromListing = async (product: Product) => {
    if (product.source !== 'marketplace' || product.listing_mode === 'currency_exchange') return;
    if (!initRequired()) return;
    setDealCreatingProductId(product.id);
    setPageMessage('');
    try {
      const deal = await apiRequest(`/api/deals?product_id=${product.id}`, initData, {method:'POST'});
      setMyDeals(current => [deal, ...current.filter(item => item.id !== deal.id)]);
      setSelectedDealId(deal.id);
      setSelectedProduct(null);
      setTab('orders');
      setPageMessage('Safe Deal создана и ожидает оплаты. Платёжный провайдер пока не подключён — деньги не списаны.');
      window.scrollTo({top:0,behavior:'smooth'});
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось создать Safe Deal.');
    } finally {
      setDealCreatingProductId(null);
    }
  };

  const openProductDetail = async (product: Product) => {
    setDetailImageFailed(false);
    setSelectedProduct(product);
    setPageMessage('');
    if (tab !== 'shop') setTab('product');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (product.source === 'marketplace') {
      try {
        const detail = await apiRequest(`/api/marketplace/products/${product.id}/detail`, initData);
        setDetailImageFailed(false);
        setSelectedProduct({ ...product, ...detail, source: 'marketplace' });
      } catch (error) {
        setPageMessage(error instanceof Error ? error.message : 'Не удалось загрузить страницу товара.');
      }
    }
  };

  const refreshProductConversations = async () => {
    if (!initRequired()) return;
    try {
      const rows = await apiRequest('/api/me/conversations', initData);
      setProductConversations(rows || []);
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось загрузить чаты.');
    }
  };

  const loadProductChatMessages = async (conversationId: number) => {
    if (!initRequired()) return;
    setProductChatLoading(true);
    setActiveConversationId(conversationId);
    try {
      const rows = await apiRequest(`/api/conversations/${conversationId}/messages`, initData);
      setProductChatMessages(rows || []);
      const conversations = await apiRequest('/api/me/conversations', initData);
      setProductConversations(conversations || []);
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось загрузить переписку.');
    } finally {
      setProductChatLoading(false);
    }
  };

  const startProductChat = async () => {
    if (!selectedProduct) return;
    if (!initRequired()) return;
    if (selectedProduct.source !== 'marketplace') {
      setPageMessage('Чат с продавцом доступен для предложений независимых магазинов. Для товаров NEXUS канал поддержки появится отдельно.');
      return;
    }
    setProductChatLoading(true);
    try {
      const conversation = await apiRequest(`/api/marketplace/products/${selectedProduct.id}/conversation`, initData, { method: 'POST' });
      setActiveConversationId(conversation.id);
      setPageMessage('');
      const [messages, conversations] = await Promise.all([
        apiRequest(`/api/conversations/${conversation.id}/messages`, initData),
        apiRequest('/api/me/conversations', initData),
      ]);
      setProductChatMessages(messages || []);
      setProductConversations(conversations || []);
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось открыть чат с продавцом.');
    } finally {
      setProductChatLoading(false);
    }
  };

  const openDealChat = async (deal: SafeDealView) => {
    if (!initRequired()) return;
    setRevealedDeliveryMessageIds([]);
    setProductChatLoading(true);
    try {
      const conversations = await apiRequest('/api/me/conversations', initData);
      setProductConversations(conversations || []);
      let conversation = (conversations || []).find((item: ProductConversationView) =>
        item.product_id === deal.product_id &&
        item.buyer_telegram_id === deal.buyer_telegram_id &&
        item.seller_telegram_id === deal.seller_telegram_id
      );
      if (!conversation) {
        conversation = await apiRequest(`/api/marketplace/products/${deal.product_id}/conversation`, initData, {method:'POST'});
      }
      setActiveConversationId(conversation.id);
      const messages = await apiRequest(`/api/conversations/${conversation.id}/messages`, initData);
      setProductChatMessages(messages || []);
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось открыть защищённый чат сделки.');
    } finally {
      setProductChatLoading(false);
    }
  };

  const copyDealDeliveryPayload = async (message: ProductChatMessageView) => {
    const payload = message.body.split('\n').slice(1).join('\n').trim();
    if (!payload) return;
    try {
      await navigator.clipboard.writeText(payload);
      setPageMessage('Данные автоматической выдачи скопированы.');
    } catch {
      setPageMessage('Не удалось скопировать данные. Выдели их и скопируй вручную.');
    }
  };

  const sendProductChatMessage = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeConversationId || !initRequired()) return;
    const body = productChatDraft.trim();
    if (!body) return;
    setProductChatSending(true);
    try {
      const message = await apiRequest(`/api/conversations/${activeConversationId}/messages`, initData, {
        method: 'POST', body: JSON.stringify({ body }),
      });
      setProductChatMessages(current => [...current, message]);
      setProductChatDraft('');
      const rows = await apiRequest('/api/me/conversations', initData);
      setProductConversations(rows || []);
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось отправить сообщение.');
    } finally {
      setProductChatSending(false);
    }
  };

  const reportCurrentProductChat = async () => {
    if (!activeConversationId || !initRequired()) return;
    const reason = window.prompt('Опиши причину жалобы на переписку. Администрация увидит её при рассмотрении:');
    if (!reason || reason.trim().length < 3) return;
    try {
      await apiRequest(`/api/conversations/${activeConversationId}/report`, initData, {
        method: 'POST', body: JSON.stringify({ reason: reason.trim() }),
      });
      setPageMessage('Жалоба передана администрации NEXUS.');
      await refreshProductConversations();
    } catch (error) { setPageMessage(error instanceof Error ? error.message : 'Не удалось отправить жалобу.'); }
  };

  const refreshAdminChatReports = async () => {
    try {
      const rows = await apiRequest('/api/admin/conversations/reports', initData);
      setAdminChatReports(rows || []);
    } catch (error) { setPageMessage(error instanceof Error ? error.message : 'Не удалось загрузить обращения по чатам.'); }
  };

  const openAdminReportedChat = async (conversationId: number) => {
    setAdminChatBusy(true);
    setAdminChatSelected(conversationId);
    try {
      const rows = await apiRequest(`/api/admin/conversations/${conversationId}/messages`, initData);
      setAdminChatMessages(rows || []);
      await refreshAdminChatReports();
      const audit = await apiRequest('/api/admin/audit?limit=100', initData);
      setAdminAudit(audit || []);
    } catch (error) { setPageMessage(error instanceof Error ? error.message : 'Нет доступа к переписке.'); }
    finally { setAdminChatBusy(false); }
  };

  const resolveAdminChatReport = async (conversationId: number) => {
    const resolution = window.prompt('Укажи результат рассмотрения жалобы:');
    if (!resolution || resolution.trim().length < 3) return;
    try {
      await apiRequest(`/api/admin/conversations/${conversationId}/resolve`, initData, {
        method: 'POST', body: JSON.stringify({ resolution: resolution.trim() }),
      });
      setPageMessage('Жалоба закрыта. Действие записано в журнал.');
      if (adminChatSelected === conversationId) { setAdminChatSelected(null); setAdminChatMessages([]); }
      await refreshAdminChatReports();
      const audit = await apiRequest('/api/admin/audit?limit=100', initData);
      setAdminAudit(audit || []);
    } catch (error) { setPageMessage(error instanceof Error ? error.message : 'Не удалось закрыть жалобу.'); }
  };

  const ownerOpenAnyChat = async (event: FormEvent) => {
    event.preventDefault();
    if (!isOwner) return;
    if (!/^\d+$/.test(ownerChatId) || ownerChatReason.trim().length < 5) {
      setPageMessage('Укажи числовой ID переписки и обоснование не короче 5 символов.'); return;
    }
    setAdminChatBusy(true);
    try {
      const rows = await apiRequest(`/api/owner/conversations/${ownerChatId}/messages?reason=${encodeURIComponent(ownerChatReason.trim())}`, initData);
      setAdminChatSelected(Number(ownerChatId));
      setAdminChatMessages(rows || []);
      const audit = await apiRequest('/api/admin/audit?limit=100', initData);
      setAdminAudit(audit || []);
      setPageMessage('Переписка открыта. Просмотр зафиксирован в журнале аудита.');
    } catch (error) { setPageMessage(error instanceof Error ? error.message : 'Не удалось открыть переписку.'); }
    finally { setAdminChatBusy(false); }
  };

  const saveShopDescription = async () => {
    if (!initRequired()) return;
    setSellerSaving(true);
    try {
      const seller = await apiRequest('/api/seller/profile', initData, {
        method: 'PATCH', body: JSON.stringify({ description: shopProfileDescription.trim() }),
      });
      setCurrentUser(current => current ? { ...current, seller } : current);
      setPageMessage('Описание магазина сохранено.');
    } catch (error) { setPageMessage((error as Error).message); }
    finally { setSellerSaving(false); }
  };

  const uploadShopImage = async (file?: File) => {
    if (!file || !initRequired()) return;
    setShopImageSaving(true);
    try {
      const data_url = await readImageDataUrl(file);
      setShopImagePreview(data_url);
      const result = await apiRequest('/api/seller/shop-image', initData, { method: 'POST', body: JSON.stringify({ data_url }) });
      setCurrentUser(current => current?.seller ? { ...current, seller: { ...current.seller, shop_image_url: result.shop_image_url } } : current);
      setShopImagePreview('');
      setPageMessage('Фото магазина обновлено.');
    } catch (error) { setShopImagePreview(''); setPageMessage((error as Error).message); }
    finally { setShopImageSaving(false); }
  };

  const removeShopImage = async () => {
    if (!initRequired()) return;
    setShopImageSaving(true);
    try {
      await apiRequest('/api/seller/shop-image', initData, { method: 'DELETE' });
      setCurrentUser(current => current?.seller ? { ...current, seller: { ...current.seller, shop_image_url: '' } } : current);
      setPageMessage('Фото магазина удалено.');
    } catch (error) { setPageMessage((error as Error).message); }
    finally { setShopImageSaving(false); }
  };

  const uploadAvatar = async (file?: File) => {
    if (!file || !initRequired()) return;
    setAvatarSaving(true);
    try {
      const data_url = await readImageDataUrl(file);
      const result = await apiRequest('/api/me/avatar', initData, { method: 'POST', body: JSON.stringify({ data_url }) });
      setCurrentUser(current => current ? { ...current, avatar_url: result.avatar_url } : current);
      setPageMessage('Фотография профиля обновлена.');
    } catch (error) { setPageMessage((error as Error).message); }
    finally { setAvatarSaving(false); }
  };

  const removeAvatar = async () => {
    if (!initRequired()) return;
    setAvatarSaving(true);
    try {
      await apiRequest('/api/me/avatar', initData, { method: 'DELETE' });
      setCurrentUser(current => current ? { ...current, avatar_url: '' } : current);
      setPageMessage('Фотография профиля удалена.');
    } catch (error) { setPageMessage((error as Error).message); }
    finally { setAvatarSaving(false); }
  };

  const changeProductCover = async (product: MarketplaceProduct, file?: File) => {
    if (!file || !initRequired()) return;
    try {
      const data_url = await readImageDataUrl(file);
      const result = await apiRequest(`/api/seller/products/${product.id}/image`, initData, { method: 'POST', body: JSON.stringify({ data_url }) });
      setSellerProducts(current => current.map(item => item.id === product.id ? { ...item, image_url: result.image_url, moderation_status: result.moderation_status, active: result.active } : item));
      await refreshMarketplace();
      setPageMessage(`Обложка товара «${product.title}» обновлена. Товар отправлен на повторную модерацию.`);
    } catch (error) { setPageMessage((error as Error).message); }
  };

  const removeProductCover = async (product: MarketplaceProduct) => {
    if (!product.image_url || !initRequired()) return;
    try {
      await apiRequest(`/api/seller/products/${product.id}/image`, initData, { method: 'DELETE' });
      setSellerProducts(current => current.map(item => item.id === product.id ? { ...item, image_url: '', moderation_status: 'pending', active: false } : item));
      await refreshMarketplace();
      setPageMessage(`Обложка товара «${product.title}» удалена. Товар отправлен на повторную модерацию.`);
    } catch (error) { setPageMessage((error as Error).message); }
  };

  const openPublicMemberProfile = (telegramId: number | string | null | undefined) => {
    // Keep 64-bit Telegram IDs as strings and navigate to a dedicated shareable page.
    const profileId = String(telegramId ?? '').trim();
    if (!/^[1-9]\d{0,19}$/.test(profileId)) {
      setPageMessage('Не удалось определить профиль участника чата. Обнови переписку и попробуй ещё раз.');
      return;
    }
    const isAlreadyProfile = /^\/profile\/[1-9]\d{0,19}\/?$/.test(window.location.pathname);
    const current = new URL(window.location.href);
    current.searchParams.delete('member');
    const returnUrl = isAlreadyProfile ? (publicMemberReturnUrl || '/') : `${current.pathname}${current.search}${current.hash}`;
    setPublicMemberReturnUrl(returnUrl);
    setPublicMemberReturnTab(tab === 'public-profile' ? 'messages' : tab);
    setPageMessage('');
    setPublicMemberError('');
    window.history.pushState({ ...(window.history.state || {}), nexusPublicMember: profileId, nexusReturnUrl: returnUrl }, '', `/profile/${profileId}`);
    setPublicMemberRouteId(profileId);
    setTab('public-profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closePublicMemberProfile = () => {
    const returnUrl = (window.history.state && window.history.state.nexusReturnUrl) || publicMemberReturnUrl || '/';
    window.history.pushState({}, '', returnUrl);
    setPublicMemberRouteId('');
    setSelectedPublicMember(null);
    setPublicMemberLoading(false);
    setPublicMemberError('');
    setTab(publicMemberReturnTab || 'messages');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openOwnProfileEditor = () => {
    if (window.location.pathname.startsWith('/profile/')) {
      const target = publicMemberReturnUrl || '/';
      window.history.pushState({}, '', target);
      setPublicMemberRouteId('');
      setSelectedPublicMember(null);
      setPublicMemberLoading(false);
      setPublicMemberError('');
    }
    setTab('profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openSellerProfile = async (sellerProfileId?: number, sellerTelegramId?: number) => {
    if (!sellerProfileId && !sellerTelegramId) { setPageMessage('Профиль магазина пока недоступен.'); return; }
    setSellerProfileLoading(true);
    setSelectedSellerProfile(null);
    setPageMessage('');
    setTab('storefront');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    try {
      // The database profile ID is a stable small integer. Avoid relying on
      // Telegram IDs in client-side routes or number conversions.
      const profile = sellerProfileId
        ? await apiRequest(`/api/seller-profiles/${sellerProfileId}/public`, '')
        : await apiRequest(`/api/sellers/${sellerTelegramId}`, '');
      setSelectedSellerProfile(profile);
    } catch (error) { setPageMessage((error as Error).message); }
    finally { setSellerProfileLoading(false); }
  };

  const submitSellerApplication = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPageMessage('');
    if (!initRequired()) return;
    setSellerSaving(true);
    try {
      const seller = await apiRequest('/api/seller/apply', initData, {
        method: 'POST', body: JSON.stringify({ shop_name: shopName.trim(), description: shopDescription.trim() }),
      });
      setCurrentUser(current => current ? { ...current, seller } : current);
      setShopName('');
      setShopDescription('');
      setPageMessage('Заявка отправлена. После проверки администрацией откроется кабинет продавца.');
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось отправить заявку.');
    } finally {
      setSellerSaving(false);
    }
  };

  const submitSellerProduct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPageMessage('');
    if (!initRequired()) return;
    const amount = Number(listingPrice.replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0) {
      setPageMessage('Укажи корректную цену больше нуля.');
      return;
    }
    const isSellerCurrencyTopup = listingType === 'account_topup' && Boolean(topupCurrencyCode.trim());
    const manualStockQuantity = Number(listingStockQuantity);
    if (listingType !== 'account_topup' && listingDelivery === 'manual' && (!Number.isInteger(manualStockQuantity) || manualStockQuantity < 1 || manualStockQuantity > 100000)) {
      setPageMessage('Укажи доступный остаток целым числом от 1 до 100 000. Для одного уникального аккаунта укажи 1.');
      return;
    }
    const stockValue = Number(topupStock.replace(',', '.'));
    const minimumValue = Number(topupMinimum.replace(',', '.'));
    if (isSellerCurrencyTopup && (!/^[A-Za-z0-9]{3}$/.test(topupCurrencyCode.trim()) || !Number.isFinite(stockValue) || !Number.isFinite(minimumValue) || stockValue <= 0 || minimumValue <= 0)) {
      setPageMessage('Проверь код валюты (3 символа) и минимальный заказ.');
      return;
    }
    setListingSaving(true);
    try {
      let coverUploadProblem = '';
      const product = await apiRequest('/api/seller/products', initData, {
        method: 'POST',
        body: JSON.stringify({
          title: listingTitle.trim(), category: listingCategory,
          product_type: listingType, product_details: JSON.stringify(listingDetails),
          description: listingDescription.trim(),
          purchase_conditions: listingExtra.purchase_conditions.trim(),
          delivery_method_details: listingExtra.delivery_method_details.trim(),
          fulfillment_time: listingExtra.fulfillment_time.trim(),
          seller_guarantees: listingExtra.seller_guarantees.trim(),
          return_policy: listingExtra.return_policy.trim(),
          additional_instructions: listingExtra.additional_instructions.trim(),
          price_minor: Math.round(amount * 100), currency: 'RUB',
          ...(isSellerCurrencyTopup ? { currency_code: topupCurrencyCode.trim().toUpperCase(), currency_unit_price_minor: Math.round(amount * 100), currency_stock_minor: Math.round(stockValue * 100), currency_min_order_minor: Math.round(minimumValue * 100) } : {}),
          image_url: listingImageUrl.trim(), delivery_type: listingDelivery,
          stock_quantity: listingDelivery === 'manual' ? manualStockQuantity : 1,
        }),
      });
      let createdProduct = product;
      if (listingDelivery === 'automatic' && listingAutoDeliveryItems.trim()) {
        const stockResult = await apiRequest(`/api/seller/products/${product.id}/delivery-stock`, initData, {
          method: 'POST', body: JSON.stringify({ items: listingAutoDeliveryItems }),
        });
        createdProduct = { ...product, stock_quantity: Number(stockResult.available || 0) };
      }
      if (listingCoverDataUrl) {
        try {
          const uploaded = await apiRequest(`/api/seller/products/${product.id}/image`, initData, {
            method: 'POST', body: JSON.stringify({ data_url: listingCoverDataUrl }),
          });
          createdProduct = { ...product, image_url: uploaded.image_url };
        } catch (uploadError) {
          coverUploadProblem = `Товар создан и отправлен на модерацию, но обложка не загрузилась: ${(uploadError as Error).message}`;
        }
      }
      setSellerProducts(current => [createdProduct, ...current]);
      setListingTitle('');
      setListingDescription('');
      setListingExtra({ purchase_conditions: '', delivery_method_details: '', fulfillment_time: '', seller_guarantees: '', return_policy: '', additional_instructions: '' });
      setListingPrice('');
      setListingStockQuantity('1');
      setTopupStock('1000');
      setTopupMinimum('1');
      setListingImageUrl('');
      setListingCoverDataUrl('');
      setListingAutoDeliveryItems('');
      setPageMessage(coverUploadProblem || 'Товар отправлен на модерацию. До одобрения он не появится в каталоге.');
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось добавить товар.');
    } finally {
      setListingSaving(false);
    }
  };

  const editSellerProduct = (product: MarketplaceProduct | Product, context: 'seller' | 'admin-marketplace' | 'admin-store' = 'seller') => {
    setEditProductContext(context);
    setEditingProduct(product);
    setEditProductDraft({
      title: product.title || '',
      category: product.category || 'digital',
      description: product.description || '',
      purchase_conditions: product.purchase_conditions || '',
      delivery_method_details: product.delivery_method_details || '',
      fulfillment_time: product.fulfillment_time || '',
      seller_guarantees: product.seller_guarantees || '',
      return_policy: product.return_policy || '',
      additional_instructions: product.additional_instructions || '',
      price: String(product.price_minor / 100),
      currency: product.currency || 'RUB',
      delivery_type: product.delivery_type === 'automatic' ? 'automatic' : 'manual',
      stock_quantity: String(Math.max(0, Number(product.stock_quantity ?? 1))),
    });
    setEditCoverDataUrl('');
    setEditCoverRemove(false);
    setEditCoverError('');
    setPageMessage('');
  };

  const saveEditedProductCover = async () => {
    if (!editingProduct || (!editCoverDataUrl && !editCoverRemove)) return;
    if (!initRequired()) return;
    setEditProductSaving(true);
    setEditCoverError('');
    try {
      const imagePath = editProductContext === 'seller'
        ? `/api/seller/products/${editingProduct.id}/image`
        : editProductContext === 'admin-marketplace'
          ? `/api/admin/marketplace/products/${editingProduct.id}/image`
          : `/api/admin/products/${editingProduct.id}/image`;
      let imageUrl = editingProduct.image_url || '';
      let moderationPatch: Record<string, unknown> = {};
      if (editCoverDataUrl) {
        const uploaded = await apiRequest(imagePath, initData, {
          method: 'POST', body: JSON.stringify({ data_url: editCoverDataUrl }),
        });
        imageUrl = uploaded.image_url || uploaded.product?.image_url || '';
        if (!imageUrl) throw new Error('Сервер не подтвердил сохранение фотографии.');
        if (editProductContext === 'seller') {
          moderationPatch = { moderation_status: uploaded.moderation_status || 'pending', active: false };
        } else if (editProductContext === 'admin-marketplace' && uploaded.product) {
          moderationPatch = { moderation_status: uploaded.product.moderation_status, active: uploaded.product.active };
        }
      } else if (editCoverRemove) {
        const removed = await apiRequest(imagePath, initData, { method: 'DELETE' });
        imageUrl = removed.image_url || removed.product?.image_url || '';
        if (editProductContext === 'seller') {
          moderationPatch = { moderation_status: removed.moderation_status || 'pending', active: false };
        }
      }
      const finalUpdated: any = { ...editingProduct, image_url: imageUrl, ...moderationPatch };
      setEditingProduct(finalUpdated);
      if (editProductContext === 'seller') setSellerProducts(current => current.map(item => item.id === finalUpdated.id ? finalUpdated : item));
      else if (editProductContext === 'admin-marketplace') setAdminMarketplaceProducts(current => current.map(item => item.id === finalUpdated.id ? finalUpdated : item));
      else setStoreProducts(current => current.map(item => item.id === finalUpdated.id ? finalUpdated : item));
      setEditCoverDataUrl('');
      setEditCoverRemove(false);
      setPageMessage('Фотография успешно сохранена.');
      await refreshMarketplace();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось сохранить фотографию.';
      setEditCoverError(`Фотография не сохранена: ${message}`);
      setPageMessage(message);
    } finally {
      setEditProductSaving(false);
    }
  };

  const saveSellerProductEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingProduct) return;
    const amount = Number(editProductDraft.price.trim().replace(',', '.'));
    if (!editProductDraft.title.trim() || editProductDraft.title.trim().length < 2 || !Number.isFinite(amount) || amount <= 0) {
      setPageMessage('Проверь название и цену товара.');
      return;
    }
    if (editProductContext === 'admin-store' || (editProductContext === 'seller' && editProductDraft.delivery_type === 'manual' && editingProduct.product_type !== 'account_topup')) {
      const stock = Number(editProductDraft.stock_quantity);
      if (!Number.isInteger(stock) || stock < 0 || stock > 100000) {
        setPageMessage('Остаток должен быть целым числом от 0 до 100 000.');
        return;
      }
    }
    if (!initRequired()) return;
    setEditProductSaving(true);
    try {
      const isSellerEdit = editProductContext === 'seller';
      const isMarketplaceProduct = editProductContext !== 'admin-store';
      const basePayload = {
        title: editProductDraft.title.trim(),
        category: editProductDraft.category,
        description: editProductDraft.description.trim(),
        price_minor: Math.round(amount * 100),
        currency: editProductDraft.currency,
        delivery_type: editProductDraft.delivery_type,
        purchase_conditions: editProductDraft.purchase_conditions.trim(),
        delivery_method_details: editProductDraft.delivery_method_details.trim(),
        fulfillment_time: editProductDraft.fulfillment_time.trim(),
        seller_guarantees: editProductDraft.seller_guarantees.trim(),
        return_policy: editProductDraft.return_policy.trim(),
        additional_instructions: editProductDraft.additional_instructions.trim(),
        ...((editProductContext === 'admin-store' || (isSellerEdit && editProductDraft.delivery_type === 'manual' && editingProduct.product_type !== 'account_topup'))
          ? { stock_quantity: Math.max(0, Math.min(100000, Math.trunc(Number(editProductDraft.stock_quantity) || 0))) }
          : {}),
      };
      const updatePath = isSellerEdit
        ? `/api/seller/products/${editingProduct.id}`
        : editProductContext === 'admin-marketplace'
          ? `/api/admin/marketplace/products/${editingProduct.id}/edit`
          : `/api/products/${editingProduct.id}`;
      const updated = await apiRequest(updatePath, initData, {
        method: 'PATCH', body: JSON.stringify(basePayload),
      });
      let finalUpdated: any = { ...updated, source: isMarketplaceProduct ? 'marketplace' : 'store' };
      const imagePath = isSellerEdit
        ? `/api/seller/products/${editingProduct.id}/image`
        : editProductContext === 'admin-marketplace'
          ? `/api/admin/marketplace/products/${editingProduct.id}/image`
          : `/api/admin/products/${editingProduct.id}/image`;
      if (editCoverDataUrl) {
        setEditCoverError('');
        const uploaded = await apiRequest(imagePath, initData, {
          method: 'POST', body: JSON.stringify({ data_url: editCoverDataUrl }),
        });
        if (!uploaded.image_url) {
          throw new Error('Сервер не вернул адрес сохранённой фотографии. Попробуй ещё раз.');
        }
        finalUpdated = { ...finalUpdated, image_url: uploaded.image_url };
        if (isSellerEdit) finalUpdated = { ...finalUpdated, moderation_status: uploaded.moderation_status || 'pending', active: false };
        setEditCoverDataUrl('');
      } else if (editCoverRemove && editingProduct.image_url) {
        setEditCoverError('');
        await apiRequest(imagePath, initData, { method: 'DELETE' });
        finalUpdated = { ...finalUpdated, image_url: '' };
        if (isSellerEdit) finalUpdated = { ...finalUpdated, moderation_status: 'pending', active: false };
        setEditCoverRemove(false);
      }

      if (editProductContext === 'seller') {
        setSellerProducts(current => current.map(item => item.id === finalUpdated.id ? finalUpdated : item));
      } else if (editProductContext === 'admin-marketplace') {
        setAdminMarketplaceProducts(current => current.map(item => item.id === finalUpdated.id ? finalUpdated : item));
      } else {
        setStoreProducts(current => current.map(item => item.id === finalUpdated.id ? finalUpdated : item));
      }
      await refreshMarketplace();
      setEditingProduct(null);
      setEditCoverDataUrl('');
      setEditCoverRemove(false);
      const message = isSellerEdit
        ? 'Изменения сохранены. Объявление отправлено на повторную модерацию и временно скрыто до одобрения.'
        : 'Изменения товара сохранены в панели модерации.';
      setPageMessage(message);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось изменить объявление.';
      if (editCoverDataUrl || editCoverRemove) {
        setEditCoverError(`Фотография не сохранена: ${message}. Окно оставлено открытым — проверь соединение и нажми «Сохранить изменения» ещё раз.`);
      }
      setPageMessage(message);
    } finally {
      setEditProductSaving(false);
    }
  };

  const deleteAdminMarketplaceProduct = async (product: MarketplaceProduct) => {
    if (!window.confirm(`Удалить объявление «${product.title}» из магазина продавца?`)) return;
    if (!initRequired()) return;
    try {
      const result = await apiRequest(`/api/admin/marketplace/products/${product.id}`, initData, { method: 'DELETE' });
      setAdminMarketplaceProducts(current => current.filter(item => item.id !== product.id));
      await refreshMarketplace();
      setPageMessage(result.archived
        ? `Объявление «${product.title}» отправлено в архив. История ${result.related_deals} существующих сделок сохранена.`
        : `Объявление «${product.title}» удалено.`);
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось удалить объявление.');
    }
  };

  const toggleAdminMarketplaceProduct = async (product: MarketplaceProduct) => {
    if (!initRequired()) return;
    try {
      const updated = await apiRequest(`/api/admin/marketplace/products/${product.id}/edit`, initData, {
        method: 'PATCH', body: JSON.stringify({ active: !product.active }),
      });
      setAdminMarketplaceProducts(current => current.map(item => item.id === updated.id ? updated : item));
      await refreshMarketplace();
      setPageMessage(updated.active ? 'Объявление опубликовано модератором.' : 'Объявление снято с публикации.');
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось изменить публикацию товара.');
    }
  };

  const deleteAdminStoreProduct = async (product: Product) => {
    if (!window.confirm(`Удалить товар NEXUS «${product.title}» без возможности восстановления?`)) return;
    if (!initRequired()) return;
    try {
      await apiRequest(`/api/products/${product.id}`, initData, { method: 'DELETE' });
      setStoreProducts(current => current.filter(item => item.id !== product.id));
      await refreshMarketplace();
      setPageMessage(`Товар NEXUS «${product.title}» удалён.`);
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось удалить товар NEXUS.');
    }
  };

  const deleteSellerProduct = async (product: MarketplaceProduct) => {
    if (!window.confirm(`Удалить объявление «${product.title}» без возможности восстановления?`)) return;
    if (!initRequired()) return;
    try {
      await apiRequest(`/api/seller/products/${product.id}`, initData, { method: 'DELETE' });
      setSellerProducts(current => current.filter(item => item.id !== product.id));
      await refreshMarketplace();
      setPageMessage('Объявление удалено.');
    } catch (error) { setPageMessage(error instanceof Error ? error.message : 'Не удалось удалить объявление.'); }
  };

  const toggleSellerProduct = async (product: MarketplaceProduct) => {
    if (!initRequired()) return;
    try {
      const updated = await apiRequest(`/api/seller/products/${product.id}`, initData, {
        method: 'PATCH', body: JSON.stringify({ active: !product.active }),
      });
      setSellerProducts(current => current.map(p => p.id === updated.id ? updated : p));
      await refreshMarketplace();
      setPageMessage(updated.active ? 'Товар опубликован.' : 'Товар снят с публикации.');
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось изменить товар.');
    }
  };

  async function refreshMarketplace() {
    const data = await fetch(`${API}/api/marketplace/products`).then(r => r.ok ? r.json() : []);
    setMarketplaceProducts(data);
  }

  const submitAdminProduct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!initRequired()) return;
    const amount = Number(adminPrice.replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0) {
      setPageMessage('Укажи корректную цену больше нуля.');
      return;
    }
    const stock = Number(adminStockQuantity);
    if (!Number.isInteger(stock) || stock < 0 || stock > 100000) {
      setPageMessage('Остаток NEXUS Official должен быть целым числом от 0 до 100 000.');
      return;
    }
    setAdminSaving(true);
    setPageMessage('');
    try {
      const product = await apiRequest('/api/products', initData, {
        method: 'POST', body: JSON.stringify({
          title: adminTitle.trim(), category: adminCategory,
          product_type: adminProductType, product_details: JSON.stringify(adminProductDetails),
          description: adminDescription.trim(), price_minor: Math.round(amount * 100),
          currency: adminCurrency, image_url: adminImageUrl.trim(), delivery_type: adminDelivery,
          stock_quantity: stock,
          ...Object.fromEntries(Object.entries(adminListingExtra).map(([key, value]) => [key, value.trim()])),
        }),
      });
      let createdProduct = product;
      let coverMessage = '';
      if (adminImageDataUrl) {
        try {
          const uploaded = await apiRequest(`/api/admin/products/${product.id}/image`, initData, {
            method: 'POST', body: JSON.stringify({ data_url: adminImageDataUrl }),
          });
          createdProduct = { ...product, image_url: uploaded.image_url || '' };
        } catch (error) {
          coverMessage = ` Фото не загрузилось: ${(error as Error).message}`;
        }
      }
      setStoreProducts(current => [{ ...createdProduct, source: 'store' }, ...current.filter(p => p.id !== product.id)]);
      setAdminTitle(''); setAdminDescription(''); setAdminPrice(''); setAdminImageUrl(''); setAdminImageDataUrl(''); setAdminProductType('digital_key'); setAdminProductDetails({platform:'Steam',region:'Global',denomination:'',card_currency:'USD',target_login:'',level:'',notes:''}); setAdminStockQuantity('1');
      setAdminListingExtra({ purchase_conditions: '', delivery_method_details: '', fulfillment_time: '', seller_guarantees: '', return_policy: '', additional_instructions: '' });
      setPageMessage(`Товар «${product.title}» добавлен и пока отключён.${coverMessage}`);
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось добавить товар.');
    } finally {
      setAdminSaving(false);
    }
  };

  const toggleOwnerProduct = async (product: Product) => {
    if (!initRequired()) return;
    try {
      const updated = await apiRequest(`/api/products/${product.id}`, initData, {
        method: 'PATCH', body: JSON.stringify({ active: !product.active }),
      });
      setStoreProducts(current => current.map(p => p.id === updated.id ? { ...updated, source: 'store' } : p));
      await refreshMarketplace();
      setPageMessage(updated.active ? 'Товар включён!' : 'Товар отключён!');
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось изменить товар.');
    }
  };

  const reviewSeller = async (seller: SellerProfile, status: SellerProfile['status']) => {
    try {
      const updated = await apiRequest(`/api/admin/sellers/${seller.id}`, initData, {
        method: 'PATCH', body: JSON.stringify({ status }),
      });
      setSellerApplications(current => current.filter(item => item.id !== seller.id));
      setAdminSellerProfiles(current => current.map(item => item.id === updated.id ? updated : item));
      setPageMessage(`Статус магазина «${updated.shop_name}»: ${statusText(updated.status)}.`);
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось обновить статус продавца.');
    }
  };

  const reviewMarketplaceProduct = async (product: MarketplaceProduct, moderation_status: 'approved' | 'rejected') => {
    try {
      const updated = await apiRequest(`/api/admin/marketplace/products/${product.id}`, initData, {
        method: 'PATCH', body: JSON.stringify({ moderation_status }),
      });
      setAdminMarketplaceProducts(current => current.map(item => item.id === updated.id ? updated : item));
      setPageMessage(`Товар «${updated.title}»: ${productStatusText(updated.moderation_status)}.`);
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось проверить товар.');
    }
  };

  const moderateUser = async (user: AdminUser, action: 'ban' | 'temporary_block' | 'unban') => {
    const duration = Math.max(1, Math.round(Number(temporaryHours) * 60));
    try {
      await apiRequest(`/api/admin/users/${encodeURIComponent(user.account_id)}/moderation`, initData, {
        method: 'PATCH',
        body: JSON.stringify({
          action,
          duration_minutes: action === 'temporary_block' ? duration : undefined,
          reason: moderationReason.trim(),
        }),
      });
      const users = await apiRequest(`/api/admin/users${adminUserQuery.trim() ? `?q=${encodeURIComponent(adminUserQuery.trim())}` : ''}`, initData);
      setAdminUsers(users);
      setPageMessage(action === 'ban' ? 'Пользователь заблокирован.' : action === 'temporary_block' ? 'Временная блокировка установлена.' : 'Ограничения пользователя сняты.');
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось изменить ограничения пользователя.');
    }
  };

  const searchAdminUsers = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = adminUserQuery.trim();
    if (!query) {
      setPageMessage('Введи NEXUS ID или никнейм для поиска.');
      return;
    }
    setAdminUserSearchBusy(true);
    try {
      const users = await apiRequest(`/api/admin/users?q=${encodeURIComponent(query)}`, initData);
      setAdminUsers(users || []);
      setPageMessage(users.length ? `Найдено аккаунтов: ${users.length}.` : 'По этому запросу аккаунты не найдены.');
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось выполнить поиск.');
    } finally {
      setAdminUserSearchBusy(false);
    }
  };

  const showAllAdminUsers = async () => {
    setAdminUserSearchBusy(true);
    try {
      const users = await apiRequest('/api/admin/users', initData);
      setAdminUsers(users || []);
      setAdminUserQuery('');
      setPageMessage(`Загружен список аккаунтов: ${users.length}.`);
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось загрузить пользователей.');
    } finally {
      setAdminUserSearchBusy(false);
    }
  };

  const controlUserFunds = async (user: AdminUser, action: 'freeze' | 'unfreeze') => {
    if (!isOwner) {
      setPageMessage('Финансовые ограничения доступны только главному администратору.');
      return;
    }
    if (action === 'freeze' && moderationReason.trim().length < 3) {
      setPageMessage('Для заморозки средств укажи причину (не менее 3 символов).');
      return;
    }
    const label = action === 'freeze' ? 'приостановить выплаты и приём новых заказов' : 'возобновить выплаты';
    if (!window.confirm(`Подтвердить действие: ${label} для @${user.nickname || user.account_id}?`)) return;
    try {
      await apiRequest(`/api/admin/users/${encodeURIComponent(user.account_id)}/funds-control`, initData, {
        method: 'PATCH',
        body: JSON.stringify({ action, reason: moderationReason.trim() }),
      });
      const query = adminUserQuery.trim();
      const users = await apiRequest(`/api/admin/users${query ? `?q=${encodeURIComponent(query)}` : ''}`, initData);
      setAdminUsers(users || []);
      setPageMessage(action === 'freeze'
        ? 'Выплаты и приём новых заказов продавца приостановлены. Денежный остаток не изменялся.'
        : 'Ограничение выплат снято.');
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось изменить финансовое ограничение.');
    }
  };

  const grantModerator = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const accountId = moderatorTargetAccountId.trim();
    if (!/^\d{1,19}$/.test(accountId)) {
      setPageMessage('Введи корректный числовой ID аккаунта NEXUS.');
      return;
    }
    setModeratorSaving(true);
    try {
      await apiRequest('/api/owner/moderators', initData, {
        method: 'POST', body: JSON.stringify({ account_id: accountId }),
      });
      const moderators = await apiRequest('/api/owner/moderators', initData);
      setModeratorAccounts(moderators || []);
      setModeratorTargetAccountId('');
      setPageMessage('Права модератора выданы.');
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось назначить модератора.');
    } finally {
      setModeratorSaving(false);
    }
  };

  const revokeModerator = async (accountId: string) => {
    if (!window.confirm(`Отозвать права модератора у аккаунта ${accountId}?`)) return;
    setModeratorSaving(true);
    try {
      await apiRequest(`/api/owner/moderators/${encodeURIComponent(accountId)}`, initData, { method: 'DELETE' });
      setModeratorAccounts(current => current.filter(item => item.account_id !== accountId));
      setPageMessage(`Права модератора у аккаунта ${accountId} отозваны.`);
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось отозвать права модератора.');
    } finally {
      setModeratorSaving(false);
    }
  };

  const openAdminShopEditor = (seller: SellerProfile) => {
    setEditingAdminShop(seller);
    setAdminShopDraft({ shop_name: seller.shop_name || '', description: seller.description || '' });
    setAdminShopImageDataUrl('');
    setAdminShopRemoveImage(false);
    setAdminShopError('');
  };

  const saveAdminShopEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingAdminShop || !initRequired()) return;
    if (adminShopDraft.shop_name.trim().length < 2) {
      setAdminShopError('Название магазина должно содержать минимум 2 символа.');
      return;
    }
    setAdminShopSaving(true);
    setAdminShopError('');
    try {
      const updated = await apiRequest(`/api/admin/sellers/${editingAdminShop.id}/edit`, initData, {
        method: 'PATCH', body: JSON.stringify({ shop_name: adminShopDraft.shop_name.trim(), description: adminShopDraft.description.trim() }),
      });
      let finalUpdated = updated as SellerProfile;
      if (adminShopImageDataUrl) {
        const uploaded = await apiRequest(`/api/admin/sellers/${editingAdminShop.id}/image`, initData, {
          method: 'POST', body: JSON.stringify({ data_url: adminShopImageDataUrl }),
        });
        finalUpdated = { ...finalUpdated, shop_image_url: uploaded.shop_image_url || '' };
        setAdminShopImageDataUrl('');
      } else if (adminShopRemoveImage && editingAdminShop.shop_image_url) {
        const removed = await apiRequest(`/api/admin/sellers/${editingAdminShop.id}/image`, initData, { method: 'DELETE' });
        finalUpdated = { ...finalUpdated, shop_image_url: removed.shop_image_url || '' };
        setAdminShopRemoveImage(false);
      }
      setAdminSellerProfiles(current => current.map(item => item.id === finalUpdated.id ? finalUpdated : item));
      setSellerApplications(current => current.map(item => item.id === finalUpdated.id ? finalUpdated : item));
      setEditingAdminShop(null);
      setPageMessage(`Данные магазина «${finalUpdated.shop_name}» сохранены.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось сохранить магазин.';
      setAdminShopError(message);
      setPageMessage(message);
    } finally {
      setAdminShopSaving(false);
    }
  };

  const openOfficialStoreEditor = () => {
    setOfficialStoreDraft({ shop_name: officialStoreProfile.shop_name || 'NEXUS Store', description: officialStoreProfile.description || '' });
    setOfficialStoreImageDataUrl('');
    setOfficialStoreRemoveImage(false);
    setOfficialStoreError('');
    setOfficialStoreEditorOpen(true);
  };

  const saveOfficialStoreEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!initRequired()) return;
    if (officialStoreDraft.shop_name.trim().length < 2) {
      setOfficialStoreError('Название магазина должно содержать минимум 2 символа.');
      return;
    }
    setOfficialStoreSaving(true);
    setOfficialStoreError('');
    try {
      let updated = await apiRequest('/api/admin/official-store', initData, {
        method: 'PATCH', body: JSON.stringify({ shop_name: officialStoreDraft.shop_name.trim(), description: officialStoreDraft.description.trim() }),
      }) as NexusOfficialStoreProfile;
      if (officialStoreImageDataUrl) {
        const uploaded = await apiRequest('/api/admin/official-store/image', initData, {
          method: 'POST', body: JSON.stringify({ data_url: officialStoreImageDataUrl }),
        });
        updated = { ...updated, shop_image_url: uploaded.shop_image_url || '' };
      } else if (officialStoreRemoveImage && officialStoreProfile.shop_image_url) {
        const removed = await apiRequest('/api/admin/official-store/image', initData, { method: 'DELETE' });
        updated = { ...updated, shop_image_url: removed.shop_image_url || '' };
      }
      setOfficialStoreProfile({ shop_name: updated.shop_name || 'NEXUS Store', description: updated.description || '', shop_image_url: updated.shop_image_url || '', updated_at: updated.updated_at || null });
      setOfficialStoreImageDataUrl('');
      setOfficialStoreRemoveImage(false);
      setOfficialStoreEditorOpen(false);
      setPageMessage('Публичные данные магазина NEXUS Official сохранены.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось сохранить магазин NEXUS Official.';
      setOfficialStoreError(message);
      setPageMessage(message);
    } finally {
      setOfficialStoreSaving(false);
    }
  };

  const changeAdminShopStatus = async (seller: SellerProfile, status: SellerProfile['status']) => {
    const actionLabel = status === 'approved' ? 'одобрить' : status === 'rejected' ? 'отклонить' : 'приостановить';
    if (!window.confirm(`Точно ${actionLabel} магазин «${seller.shop_name}»?`)) return;
    try {
      const updated = await apiRequest(`/api/admin/sellers/${seller.id}`, initData, {
        method: 'PATCH', body: JSON.stringify({ status }),
      });
      setAdminSellerProfiles(current => current.map(item => item.id === updated.id ? updated : item));
      setSellerApplications(current => status === 'pending' ? current : current.filter(item => item.id !== updated.id));
      setPageMessage(`Магазин «${updated.shop_name}»: ${statusText(updated.status)}.`);
      if (status !== 'approved') {
        setAdminMarketplaceProducts(current => current.map(product => product.seller_id === seller.id ? { ...product, active: false } : product));
      }
      await refreshMarketplace();
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось изменить статус магазина.');
    }
  };

  const reloadAdminMarketplace = async () => {
    // apiRequest самостоятельно добавляет Bearer-токен из localStorage,
    // поэтому обновление должно работать и вне Telegram, когда initData пуст.
    if (adminQueueRefreshing) return;
    setAdminQueueRefreshing(true);
    setPageMessage('');
    try {
      const [allStore, products, sellers, users, auditRows, allSellers] = await Promise.all([
        apiRequest('/api/admin/products', initData),
        apiRequest('/api/admin/marketplace/products', initData),
        apiRequest('/api/admin/sellers?status=pending', initData),
        apiRequest('/api/admin/users', initData),
        apiRequest('/api/admin/audit?limit=100', initData),
        apiRequest('/api/admin/sellers', initData),
      ]);
      setStoreProducts((allStore || []).map((product: any) => ({ ...product, source: 'store' })));
      setAdminMarketplaceProducts(products || []);
      setSellerApplications(sellers || []);
      setAdminUsers(users || []);
      setAdminSellerProfiles(allSellers || []);
      setAdminAudit(auditRows || []);
      setPageMessage('Очередь модерации обновлена.');
    } catch (error) {
      setPageMessage(error instanceof Error
        ? `Не удалось обновить очередь модерации: ${error.message}`
        : 'Не удалось обновить очередь модерации. Проверь подключение к серверу.');
    } finally {
      setAdminQueueRefreshing(false);
    }
  };

  const startGooglePrompt = () => {
    const googleId = window.google?.accounts?.id;
    if (!googleReady || !googleId) {
      setPageMessage('Google ещё загружается. Попробуй нажать ещё раз через секунду.');
      return;
    }
    setGoogleFallback(false);
    googleId.prompt((notification: any) => {
      if (notification?.isNotDisplayed?.() || notification?.isSkippedMoment?.()) {
        setGoogleFallback(true);
      }
    });
  };

  const startTelegramLogin = async (purpose: 'login' | 'recovery' = 'login') => {
    setAuthBusy(true);
    try {
      const query = purpose === 'recovery'
        ? `?purpose=recovery&username=${encodeURIComponent(recoveryNickname.trim())}`
        : '';
      const result = await apiRequest(`/api/auth/telegram/start${query}`, '', {});
      window.location.href = result.authorization_url;
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось начать вход через Telegram.');
      setAuthBusy(false);
    }
  };

  const submitPasswordLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setAuthBusy(true); setPageMessage('');
    try {
      const result = await apiRequest('/api/auth/password/login', '', {method:'POST', body:JSON.stringify({email:loginMethod === 'email' ? loginEmail.trim() : null, nickname:loginMethod === 'nickname' ? loginNickname.trim() : null, password:loginPassword})});
      if (result.requires_2fa) { setTwoFactorChallenge(result.challenge_id); setTwoFactorCode(''); setAuthView('verify2fa'); setPageMessage('Код отправлен на привязанную почту. Он действует 5 минут.'); return; }
      localStorage.setItem('nexus_access_token', result.access_token);
      setAuthToken(result.access_token); setNeedsRegistration(false); window.location.reload();
    } catch (error) { setPageMessage(error instanceof Error ? error.message : 'Не удалось войти.'); }
    finally { setAuthBusy(false); }
  };

  const submitEmailTwoFactor = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setAuthBusy(true); setPageMessage('');
    try {
      const result = await apiRequest('/api/auth/password/login/verify-email', '', {method:'POST', body:JSON.stringify({challenge_id:twoFactorChallenge, code:twoFactorCode})});
      localStorage.setItem('nexus_access_token', result.access_token); setAuthToken(result.access_token); setNeedsRegistration(false); window.location.reload();
    } catch (error) { setPageMessage(error instanceof Error ? error.message : 'Не удалось подтвердить код.'); }
    finally { setAuthBusy(false); }
  };

  const updateEmailTwoFactor = async (enabled: boolean) => {
    setAuthBusy(true); setPageMessage('');
    try {
      const result = await apiRequest('/api/auth/password/2fa', initData, {method:'POST', body:JSON.stringify({enabled, current_password:twoFactorCurrentPassword})});
      setEmail2faEnabled(Boolean(result.email_2fa_enabled)); setTwoFactorCurrentPassword(''); setPageMessage(enabled ? 'Email 2FA включена.' : 'Email 2FA отключена.');
    } catch (error) { setPageMessage(error instanceof Error ? error.message : 'Не удалось изменить настройку 2FA.'); }
    finally { setAuthBusy(false); }
  };

  const submitRegistration = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setAuthBusy(true); setPageMessage('');
    const publicNickname = publicNicknameDraft.trim();
    if (!/^[A-Za-z0-9_-]{3,20}$/.test(publicNickname)) {
      setPageMessage('Публичный ник должен содержать 3–20 символов: только английские буквы, цифры, _ и -.');
      setAuthBusy(false);
      return;
    }
    try {
      const result = await apiRequest('/api/auth/register/complete', '', {method:'POST', body:JSON.stringify({registration_token:setupToken, nickname:nickname.trim(), public_nickname:publicNickname, password:newPassword, password_confirm:confirmPassword})});
      localStorage.setItem('nexus_access_token', result.access_token);
      setAuthToken(result.access_token); setNeedsRegistration(false); window.location.reload();
    } catch (error) { setPageMessage(error instanceof Error ? error.message : 'Не удалось создать NEXUS ID.'); }
    finally { setAuthBusy(false); }
  };

  const submitPublicNickname = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (authBusy) return;
    const value = publicNicknameDraft.trim();
    if (!/^[A-Za-z0-9_-]{3,20}$/.test(value)) {
      setPageMessage('Ник должен содержать 3–20 символов: только английские буквы, цифры, _ и -.');
      return;
    }
    setAuthBusy(true);
    setPageMessage('');
    try {
      const result = await apiRequest('/api/me/public-nickname', initData, {
        method: 'POST', body: JSON.stringify({ public_nickname: value }),
      });
      setCurrentUser(current => current ? { ...current, public_nickname: result.public_nickname, public_nickname_required: false } : current);
      setPublicNicknameDraft(result.public_nickname);
      setNeedsPublicNickname(false);
      setPageMessage('Публичный ник закреплён за аккаунтом. Изменить его больше нельзя.');
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось сохранить публичный ник.');
    } finally { setAuthBusy(false); }
  };

  const savePublicProfile = async () => {
    if (!initRequired() || profileSaving) return;
    setProfileSaving(true);
    setPageMessage('');
    try {
      const result = await apiRequest('/api/me/profile', initData, {
        method: 'PATCH', body: JSON.stringify({ bio: profileBioDraft }),
      });
      setCurrentUser(current => current ? { ...current, bio: result.bio || '' } : current);
      setProfileBioDraft(result.bio || '');
      setPageMessage('Публичный профиль сохранён.');
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось сохранить профиль.');
    } finally { setProfileSaving(false); }
  };

  const requestNicknameRecoveryByEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setAuthBusy(true); setPageMessage('');
    try {
      const result = await apiRequest('/api/auth/password/recovery/email/request', '', {
        method: 'POST', body: JSON.stringify({email: recoveryEmail.trim(), mode: recoveryMode}),
      });
      setRecoveryEmailChallenge(result.challenge_id || '');
      setRecoveryEmailCode('');
      setRecoveryEmailStep('verify');
      setPageMessage(result.message || 'Проверь почту и введи код подтверждения.');
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось отправить код восстановления.');
    } finally { setAuthBusy(false); }
  };

  const verifyNicknameRecoveryByEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setAuthBusy(true); setPageMessage('');
    try {
      const result = await apiRequest('/api/auth/password/recovery/email/verify', '', {
        method: 'POST', body: JSON.stringify({
          challenge_id: recoveryEmailChallenge,
          email: recoveryEmail.trim(),
          code: recoveryEmailCode,
          mode: recoveryMode,
        }),
      });
      const accounts = (result.accounts || []) as Array<{nickname: string; reset_token?: string}>;
      if (!accounts.length) {
        setPageMessage('Для этой подтверждённой почты не найден NEXUS ID. Проверь адрес или попробуй другой привязанный способ входа.');
        setRecoveryEmailStep('input');
        return;
      }
      setRecoveryEmailAccounts(accounts);
      setLoginEmail(recoveryEmail.trim());
      setRecoveryEmailStep('accounts');
      setPageMessage(recoveryMode === 'nickname'
        ? 'Почта подтверждена. Вот NEXUS ID, привязанные к этому адресу.'
        : 'Почта подтверждена. Выбери NEXUS ID, пароль которого нужно восстановить.');
    } catch (error) {
      setPageMessage(error instanceof Error ? error.message : 'Не удалось проверить код.');
    } finally { setAuthBusy(false); }
  };

  const selectEmailRecoveryAccount = (account: {nickname: string; reset_token?: string}) => {
    setRecoveryNickname(account.nickname);
    setLoginNickname(account.nickname);
    if (recoveryMode === 'nickname') {
      setAuthView('login');
      setRecoveryEmailStep('input');
      setPageMessage(`Твой NEXUS ID: @${account.nickname}. Никнейм уже подставлен в форму входа.`);
      return;
    }
    if (!account.reset_token) {
      setPageMessage('Не удалось подготовить смену пароля. Запроси новый код восстановления.');
      return;
    }
    setResetToken(account.reset_token);
    setAuthView('reset');
    setPageMessage(`Почта подтверждена для @${account.nickname}. Теперь задай новый пароль.`);
  };

  const startPasswordRecovery = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setAuthBusy(true); setPageMessage('');
    try {
      const result = await apiRequest('/api/auth/password/reset/options', '', {method:'POST', body:JSON.stringify({nickname:recoveryNickname.trim()})});
      setRecoveryProviders(result.providers || []); setAuthNonce(''); setGoogleReady(false); setGoogleFallback(false); setRecoveryReady(true);
      if (!result.providers?.length) setPageMessage('Для этого никнейма не найден способ восстановления. Проверь никнейм и доступ к привязанному провайдеру.');
      else setPageMessage('Выбери привязанный способ подтверждения личности.');
    } catch (error) { setPageMessage(error instanceof Error ? error.message : 'Не удалось начать восстановление.'); }
    finally { setAuthBusy(false); }
  };

  const submitPasswordReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setAuthBusy(true); setPageMessage('');
    try {
      const result = await apiRequest('/api/auth/password/reset/confirm', '', {method:'POST', body:JSON.stringify({reset_token:resetToken, password:newPassword, password_confirm:confirmPassword})});
      setPageMessage('Пароль изменён. Теперь войди с новым паролем.');
      setLoginNickname(result.nickname || recoveryNickname); setLoginEmail(recoveryEmail.trim() || loginEmail); setLoginPassword(''); setNewPassword(''); setConfirmPassword('');
      setResetToken(''); setRecoveryReady(false); setRecoveryEmailStep('input'); setRecoveryEmailCode(''); setRecoveryEmailChallenge(''); setRecoveryEmailAccounts([]); setAuthView('login');
    } catch (error) { setPageMessage(error instanceof Error ? error.message : 'Не удалось изменить пароль.'); }
    finally { setAuthBusy(false); }
  };

  useEffect(() => {
    if (!selectedProduct) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedProduct(null);
        if (tab === 'product') setTab('shop');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedProduct?.id, tab]);

  return <main className={`app app-redesign nx-shell page-${tab}`} data-shop-section={tab === 'shop' ? shopSection : undefined}>
    <header className="market-header">
      <div className="market-header-main">
        <button className="market-brand" onClick={() => { setTab('shop'); setShopSection('home'); setSteamPanelOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }} aria-label="NEXUSPLAY — на главную">
          <span className="market-brand-mark" aria-hidden="true">
            <svg className="nexus-brand-symbol" viewBox="0 0 48 48" role="img" aria-hidden="true" focusable="false">
              <defs><linearGradient id="nexus-mark-gradient" x1="7" y1="5" x2="40" y2="43" gradientUnits="userSpaceOnUse"><stop stopColor="#66E7FF"/><stop offset="1" stopColor="#079BD2"/></linearGradient></defs>
              <rect className="nexus-brand-tile" x="2" y="2" width="44" height="44" rx="12"/>
              <path className="nexus-brand-letter" d="M12.5 35V13L35.5 35V13" stroke="url(#nexus-mark-gradient)"/>
              <path className="nexus-brand-spark" d="M36 5.5L37.8 9.7L42 11.5L37.8 13.3L36 17.5L34.2 13.3L30 11.5L34.2 9.7Z"/>
            </svg>
          </span>
          <span className="market-brand-copy"><b>NEXUS<span>PLAY</span></b></span>
        </button>
        <nav className="market-top-nav" aria-label="Основная навигация">
          <button className={tab === 'shop' && shopSection === 'home' ? 'active' : ''} onClick={() => { setTab('shop'); setShopSection('home'); setSteamPanelOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><span>Главная</span></button>
          <button className={tab === 'shop' && shopSection === 'market' ? 'active' : ''} onClick={() => { setTab('shop'); setShopSection('market'); setSteamPanelOpen(false); window.setTimeout(() => scrollToLandingSection('market-catalog'), 80); }}><span>Маркет</span></button>
          <button className={tab === 'shop' && shopSection === 'steam' ? 'active' : ''} onClick={() => { setTab('shop'); setSteamPanelOpen(!steamPanelOpen); setShopSection(steamPanelOpen ? 'home' : 'steam'); window.setTimeout(() => scrollToLandingSection('steam-topup-form'), 100); }}><span>Пополнение Steam</span></button>
          <button className={tab === 'shop' && shopSection === 'sellers' ? 'active' : ''} onClick={() => { setTab('shop'); setShopSection('sellers'); setSteamPanelOpen(false); window.setTimeout(() => scrollToLandingSection('seller-ranking'), 80); }}><span>Продавцы</span></button>
          <button className={tab === 'support' ? 'active' : ''} onClick={() => { setSupportTopic(null); setTab('support'); setAccountMenuOpen(false); }}><span>Поддержка</span></button>
        </nav>
        <div className="market-header-actions">
          <button type="button" className="market-theme-toggle" onClick={() => setVisualTheme(resolvedTheme === 'dark' ? 'light' : 'dark')} aria-label={resolvedTheme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'} title={resolvedTheme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}>{resolvedTheme === 'dark' ? '☀' : '☾'}</button>
          <button type="button" className="market-header-search" onClick={() => { setTab('shop'); setShopSection('market'); window.setTimeout(() => { scrollToLandingSection('market-catalog'); document.getElementById('market-search-input')?.focus(); }, 100); }} aria-label="Поиск" title="Поиск"><Search size={18}/></button>
          <button type="button" className={`market-header-icon-button ${tab === 'favorites' ? 'active' : ''}`} onClick={() => setTab('favorites')} aria-label="Избранное" title="Избранное">
            <Heart size={18} />{favorites.length > 0 && <i>{favorites.length > 99 ? '99+' : favorites.length}</i>}
          </button>
          <button type="button" className={`market-header-icon-button ${tab === 'notifications' ? 'active' : ''}`} onClick={() => setTab('notifications')} aria-label="Уведомления" title="Уведомления">
            <Bell size={18} />{notifications.filter(n => !n.read_at).length > 0 && <i>{notifications.filter(n => !n.read_at).length > 99 ? '99+' : notifications.filter(n => !n.read_at).length}</i>}
          </button>
          <button className="market-cart-button" onClick={() => setTab('cart')} aria-label="Корзина">
            <ShoppingCart size={18} /><span>Корзина</span>{count > 0 && <i>{count}</i>}
          </button>
          <div ref={accountMenuRef} className={`market-account-menu ${accountMenuOpen ? 'is-open' : ''}`}>
            <button className={`market-profile-button ${tab === 'profile' ? 'active' : ''}`} onClick={() => { setAccountMenuOpen(false); setTab('profile'); }} aria-label="Профиль">{currentUser?.avatar_url ? <img src={imageSrc(currentUser.avatar_url)} alt=""/> : <UserRound size={18} />}</button>
            <button ref={accountMenuToggleRef} type="button" className="market-account-menu-toggle" onClick={() => setAccountMenuOpen(open => !open)} aria-label="Открыть разделы аккаунта" aria-haspopup="menu" aria-expanded={accountMenuOpen} aria-controls="nexus-account-dropdown"><ChevronDown size={15}/></button>

          </div>
        </div>
      </div>
      <div className="market-header-meta">
        <span><span className="meta-dot" /> NEXUS MARKETPLACE</span>
        <span><Monitor size={13} /> Web и Telegram Mini App</span>
        {isAdmin && <button onClick={() => { setTab('admin'); setPageMessage(''); }}><ShieldCheck size={13} /> Панель модератора</button>}
      </div>
    </header>

    {accountMenuOpen && accountMenuPosition && createPortal(
      <div
        ref={accountMenuDropdownRef}
        id="nexus-account-dropdown"
        className="market-account-dropdown market-account-dropdown-portal"
        role="menu"
        aria-label="Разделы аккаунта"
        style={{
          '--account-menu-top': accountMenuPosition.top + 'px',
          '--account-menu-left': accountMenuPosition.left + 'px',
          '--account-menu-width': accountMenuPosition.width + 'px',
        } as CSSProperties}
      >
        <div className="market-account-dropdown-heading"><small>ЛИЧНЫЙ КАБИНЕТ</small><b>{currentUser?.public_nickname || currentUser?.first_name || 'Аккаунт NEXUS'}</b></div>
        <button type="button" role="menuitem" onClick={() => { setAccountMenuOpen(false); setTab('profile'); }}><UserRound size={16}/>Профиль</button>
        <button type="button" role="menuitem" onClick={() => { setAccountMenuOpen(false); setTab('orders'); }}><PackageCheck size={16}/>Мои сделки{myDeals.length > 0 && <i>{myDeals.length > 99 ? '99+' : myDeals.length}</i>}</button>
        <button type="button" role="menuitem" onClick={() => { setAccountMenuOpen(false); setTab('messages'); }}><MessageCircle size={16}/>Сообщения{productConversations.reduce((sum,item) => sum + (item.unread_count || 0),0) > 0 && <i>{productConversations.reduce((sum,item) => sum + (item.unread_count || 0),0)}</i>}</button>
        <button type="button" role="menuitem" onClick={() => { setAccountMenuOpen(false); setTab('favorites'); }}><Heart size={16}/>Избранное{favorites.length > 0 && <i>{favorites.length > 99 ? '99+' : favorites.length}</i>}</button>
        <button type="button" role="menuitem" onClick={() => { setAccountMenuOpen(false); setTab('notifications'); }}><Bell size={16}/>Уведомления{notifications.filter(item => !item.read_at).length > 0 && <i>{notifications.filter(item => !item.read_at).length}</i>}</button>
        {currentUser?.seller?.status === 'approved' && <button type="button" role="menuitem" onClick={() => { setAccountMenuOpen(false); setTab('seller'); }}><Store size={16}/>Кабинет продавца</button>}
        <div className="market-account-dropdown-divider"/>
        <button type="button" role="menuitem" onClick={() => { setAccountMenuOpen(false); setSupportTopic(null); setTab('support'); }}><Headset size={16}/>Центр поддержки</button>
      </div>,
      document.body
    )}

    {needsPublicNickname && hasSession && !needsRegistration && <div className="nexus-public-nickname-gate" role="dialog" aria-modal="true" aria-labelledby="public-nickname-gate-title">
      <section className="nexus-public-nickname-gate-card">
        <span className="auth-section-kicker">НАСТРОЙКА АККАУНТА</span>
        <h2 id="public-nickname-gate-title">Создай публичный ник</h2>
        <p>После обновления NEXUSPLAY у каждого участника будет отдельное публичное имя. Оно будет отображаться в профиле, переписках и отзывах. Выбрать его можно только один раз.</p>
        <form className="auth-form" onSubmit={submitPublicNickname}>
          <div className="admin-field"><label htmlFor="legacy-public-nickname">Публичный ник</label><input id="legacy-public-nickname" value={publicNicknameDraft} onChange={e=>setPublicNicknameDraft(e.target.value)} minLength={3} maxLength={20} pattern="[A-Za-z0-9_-]{3,20}" autoComplete="nickname" placeholder="Например, EgorPlay" required autoFocus/><small>3–20 символов: английские буквы A–Z, цифры 0–9, _ и -.</small></div>
          <button className="admin-submit" disabled={authBusy}>{authBusy ? 'Сохраняем…' : 'Закрепить публичный ник'}</button>
        </form>
        {pageMessage && <p className="notice">{pageMessage}</p>}
      </section>
    </div>}

    {(!hasSession || needsRegistration) && tab === 'profile' && <div className="admin-card auth-card">
      {authView === 'complete' ? <>
        <span className="auth-section-kicker">ПОДТВЕРЖДЕНО ЧЕРЕЗ {activeAuthProvider === 'google' ? 'GOOGLE' : activeAuthProvider === 'telegram' ? 'TELEGRAM' : 'ПРОВАЙДЕР'}</span>
        <h3>Создай свой NEXUS ID</h3>
        <p className="muted">При создании аккаунта выбери отдельный публичный ник и NEXUS ID для входа. Публичный ник будет виден другим пользователям и после сохранения не меняется.</p>
        <form className="auth-form" onSubmit={submitRegistration}>
          <div className="admin-field"><label>Публичный ник</label><input value={publicNicknameDraft} onChange={e=>setPublicNicknameDraft(e.target.value)} minLength={3} maxLength={20} pattern="[A-Za-z0-9_-]{3,20}" autoComplete="nickname" placeholder="Например, EgorPlay" required /><small>3–20 символов: английские буквы, цифры, _ и -. Будет отображаться в профиле, чате и отзывах; изменить его нельзя.</small></div>
          <div className="admin-field"><label>NEXUS ID для входа</label><input value={nickname} onChange={e=>setNickname(e.target.value)} minLength={3} maxLength={24} pattern="[A-Za-z0-9_]{3,24}" autoComplete="username" placeholder="Например, Egor_Play" required /><small>3–24 символа: латинские буквы, цифры и _</small></div>
          <div className="admin-field"><label>Пароль</label><input type="password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} minLength={10} maxLength={128} autoComplete="new-password" placeholder="Не менее 10 символов" required /></div>
          <div className="admin-field"><label>Повтори пароль</label><input type="password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} minLength={10} maxLength={128} autoComplete="new-password" placeholder="Повтори пароль" required /></div>
          <button className="admin-submit" disabled={authBusy || !setupToken}>{authBusy ? 'Создаём аккаунт...' : 'Создать NEXUS ID'}</button>
        </form>
      </> : authView === 'login' ? <>
        <h3>Войти по NEXUS ID</h3><p className="muted">Укажи подтверждённую почту, привязанную к аккаунту, никнейм и пароль.</p>
        <form className="auth-form" onSubmit={submitPasswordLogin}>
          <div className="admin-field">
  <div className="auth-login-methods">
    <button type="button" className={loginMethod === 'email' ? 'auth-login-method active' : 'auth-login-method'} onClick={() => setLoginMethod('email')}>По почте</button>
    <button type="button" className={loginMethod === 'nickname' ? 'auth-login-method active' : 'auth-login-method'} onClick={() => setLoginMethod('nickname')}>По нику</button>
  </div>
  <label>{loginMethod === 'email' ? 'Подтверждённая почта' : 'Никнейм NEXUS ID'}</label>
  {loginMethod === 'email'
    ? <input type="email" name="account_email" value={loginEmail} onChange={e=>setLoginEmail(e.target.value)} autoComplete="off" placeholder="name@example.com" required />
    : <input type="text" name="nickname" value={loginNickname} onChange={e=>setLoginNickname(e.target.value)} autoComplete="username" placeholder="Твой никнейм" required />}
</div>
<div className="admin-field"><label>Пароль</label><input type="password" name="password" value={loginPassword} onChange={e=>setLoginPassword(e.target.value)} autoComplete="current-password" placeholder="Твой пароль" required /></div>
          <button className="admin-submit" disabled={authBusy}>{authBusy ? 'Входим...' : 'Войти'}</button>
        </form>
        <div className="auth-recovery-links">
          <button className="auth-text-button" onClick={()=>{setAuthNonce('');setGoogleReady(false);setGoogleFallback(false);setAuthView('forgot');setRecoveryMode('nickname');setRecoveryReady(false);setRecoveryEmailStep('input');setRecoveryEmailCode('');setRecoveryEmailChallenge('');setRecoveryEmailAccounts([]);setPageMessage('');}}>Не помню никнейм</button>
          <button className="auth-text-button" onClick={()=>{setAuthNonce('');setGoogleReady(false);setGoogleFallback(false);setAuthView('forgot');setRecoveryMode('password');setRecoveryReady(false);setRecoveryEmailStep('input');setRecoveryEmailCode('');setRecoveryEmailChallenge('');setRecoveryEmailAccounts([]);setPageMessage('');}}>Не помню пароль</button>
        </div>
        <button className="auth-secondary-button" onClick={()=>{setAuthNonce('');setGoogleReady(false);setGoogleFallback(false);setAuthView('signin');setPageMessage('');}}>Другие способы входа</button>
      </> : authView === 'verify2fa' ? <>
        <h3>Подтверди вход</h3><p className="muted">Введи шестизначный код из письма. Код действует 5 минут.</p>
        <form className="auth-form" onSubmit={submitEmailTwoFactor}>
          <div className="admin-field"><label>Код из письма</label><input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={twoFactorCode} onChange={e=>setTwoFactorCode(e.target.value.replace(/\D/g,'').slice(0,6))} placeholder="000000" required /></div>
          <button className="admin-submit" disabled={authBusy || twoFactorCode.length !== 6}>{authBusy ? 'Проверяем...' : 'Подтвердить и войти'}</button>
        </form>
        <button className="auth-secondary-button" onClick={()=>{setAuthView('login');setTwoFactorChallenge('');setTwoFactorCode('');setPageMessage('');}}>Вернуться ко входу</button>
            </> : authView === 'forgot' ? <>
        <h3>{recoveryMode === 'nickname' ? 'Не помню никнейм' : 'Восстановление пароля'}</h3>
        {recoveryEmailStep !== 'nickname' ? <>
          <p className="muted">{recoveryMode === 'nickname'
            ? 'Введи подтверждённую почту, привязанную к NEXUS ID. После проверки покажем твой никнейм.'
            : 'Введи подтверждённую почту, привязанную к NEXUS ID. После проверки сможешь выбрать аккаунт и задать новый пароль.'}</p>
          {recoveryEmailStep === 'input' ? <form className="auth-form" onSubmit={requestNicknameRecoveryByEmail}>
            <div className="admin-field"><label>Почта, привязанная к аккаунту</label><input type="email" value={recoveryEmail} onChange={e=>setRecoveryEmail(e.target.value)} autoComplete="email" placeholder="name@example.com" required /></div>
            <button className="admin-submit" disabled={authBusy}>{authBusy ? 'Отправляем...' : 'Отправить код на почту'}</button>
          </form> : recoveryEmailStep === 'verify' ? <form className="auth-form" onSubmit={verifyNicknameRecoveryByEmail}>
            <div className="admin-field"><label>Шестизначный код из письма</label><input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={recoveryEmailCode} onChange={e=>setRecoveryEmailCode(e.target.value.replace(/\D/g,'').slice(0,6))} placeholder="000000" required /><small>Код действует 5 минут. Почта: {recoveryEmail}</small></div>
            <button className="admin-submit" disabled={authBusy || recoveryEmailCode.length !== 6}>{authBusy ? 'Проверяем...' : 'Подтвердить почту'}</button>
            <button type="button" className="auth-secondary-button" onClick={()=>{setRecoveryEmailStep('input');setRecoveryEmailCode('');setPageMessage('');}}>Изменить почту</button>
          </form> : <div className="auth-provider-actions">
            <p className="muted">{recoveryMode === 'nickname' ? 'NEXUS ID, привязанные к этой почте:' : 'Выбери аккаунт, пароль которого нужно изменить:'}</p>
            {recoveryEmailAccounts.map(account => <button key={account.nickname} className="auth-secondary-button recovery-account-button" onClick={()=>selectEmailRecoveryAccount(account)}>{recoveryMode === 'nickname' ? `Показать @${account.nickname}` : `Изменить пароль · @${account.nickname}`}</button>)}
          </div>}
          {recoveryMode === 'password' && <button className="auth-secondary-button" onClick={()=>{setRecoveryEmailStep('nickname');setRecoveryReady(false);setPageMessage('');}}>Помню никнейм — восстановить через Google/Telegram</button>}
        </> : <>
          <p className="muted">Введи никнейм и подтверди владение Google или Telegram, уже привязанным к этому NEXUS ID.</p>
          {!recoveryReady ? <form className="auth-form" onSubmit={startPasswordRecovery}>
            <div className="admin-field"><label>Никнейм NEXUS</label><input value={recoveryNickname} onChange={e=>setRecoveryNickname(e.target.value)} autoComplete="username" placeholder="Введи свой никнейм" required /></div>
            <button className="admin-submit" disabled={authBusy}>{authBusy ? 'Проверяем...' : 'Продолжить'}</button>
          </form> : <div className="auth-provider-actions">
            {recoveryProviders.includes('google') && <><button className="auth-provider-button google-provider-button" disabled={authBusy || !googleReady} onClick={startGooglePrompt}><span className="google-letter">G</span><span>Подтвердить через Google</span></button>{googleFallback && <div className="google-auth-frame google-fallback-frame"><div ref={googleButtonRef} /></div>}</>}
            {recoveryProviders.includes('telegram') && <button className="auth-provider-button telegram-provider-button" disabled={authBusy} onClick={()=>void startTelegramLogin('recovery')}><span className="telegram-letter">➤</span><span>Подтвердить через Telegram</span></button>}
            {!recoveryProviders.length && <button className="auth-secondary-button" onClick={()=>{setRecoveryReady(false);setPageMessage('');}}>Попробовать другой никнейм</button>}
          </div>}
          <button className="auth-secondary-button" onClick={()=>{setRecoveryEmailStep('input');setRecoveryReady(false);setPageMessage('');}}>Вернуться к восстановлению по почте</button>
        </>}
        <button className="auth-secondary-button" onClick={()=>{setAuthNonce('');setGoogleReady(false);setGoogleFallback(false);setAuthView('login');setRecoveryReady(false);setRecoveryEmailStep('input');setPageMessage('');}}>Вернуться ко входу</button>
      </> : authView === 'reset' ? <>
        <h3>Создай новый пароль</h3><p className="muted">Личность подтверждена. Придумай новый пароль для своего NEXUS ID.</p>
        <form className="auth-form" onSubmit={submitPasswordReset}>
          <div className="admin-field"><label>Новый пароль</label><input type="password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} minLength={10} maxLength={128} autoComplete="new-password" required /></div>
          <div className="admin-field"><label>Повтори новый пароль</label><input type="password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} minLength={10} maxLength={128} autoComplete="new-password" required /></div>
          <button className="admin-submit" disabled={authBusy || !resetToken}>{authBusy ? 'Сохраняем...' : 'Изменить пароль'}</button>
        </form>
      </> : <>
        <h3>Вход в NEXUS</h3><p className="muted">Подтверди аккаунт через Google или Telegram. При первом входе ты создашь никнейм и пароль NEXUS ID.</p>
        {authConfig.google_client_id ? <><button className="auth-provider-button google-provider-button" disabled={authBusy || !googleReady} onClick={startGooglePrompt}><span className="google-letter">G</span><span>Продолжить с Google</span></button>{googleFallback && <div className="google-auth-frame google-fallback-frame"><div ref={googleButtonRef} /></div>}</> : <p className="muted">Вход Google пока не настроен владельцем сайта.</p>}
        {authConfig.telegram_login_enabled && <button className="auth-provider-button telegram-provider-button" disabled={authBusy} onClick={()=>void startTelegramLogin('login')}><span className="telegram-letter">➤</span><span>Продолжить через Telegram</span></button>}
        <div className="auth-divider"><span>Уже есть NEXUS ID?</span></div>
        <button className="auth-secondary-button" onClick={()=>{setAuthView('login');setPageMessage('');}}>Войти по почте или никнейму</button>
        <p className="auth-footnote">Новый пользователь? Сначала подтверди Google или Telegram — после этого мы создадим твой NEXUS ID.</p>
      </>}
      {pageMessage && <p className="notice auth-notice">{pageMessage}</p>}
    </div>}

    {tab === 'shop' && <>
      {(shopSection === 'home' || shopSection === 'sellers' || shopSection === 'market' || shopSection === 'steam') && <>
      <NexusTrailerHero
        onChooseGame={chooseLandingCategory}
        onOpenSteam={() => { setSteamPanelOpen(!steamPanelOpen); setShopSection(steamPanelOpen ? 'home' : 'steam'); }}
      />

      <section className="nexus-benefits-strip" aria-label="Преимущества NEXUSPLAY">
        <div><ShieldCheck size={28}/><span><b>Проверенные продавцы</b><small>Безопасные сделки</small></span></div>
        <div><Zap size={28}/><span><b>Мгновенная доставка</b><small>Получай товар сразу</small></span></div>
        <div><span className="nexus-percent-icon">%</span><span><b>Выгодные цены</b><small>Лучшие предложения</small></span></div>
        <div><Headset size={28}/><span><b>Поддержка 24/7</b><small>Мы всегда на связи</small></span></div>
      </section>

      <section className="nexus-landing-section nexus-categories-section">
        <div className="nexus-landing-section-heading"><h2>Популярные категории</h2><button type="button" onClick={() => { resetCatalogFilters(); setShopSection('market'); window.setTimeout(() => scrollToLandingSection('market-catalog'), 60); }}>Смотреть все <ArrowRight size={14}/></button></div>
        <div className="nexus-category-tiles">
          {landingCategories.map(item => <button type="button" className={`nexus-category-tile category-${item.id}`} key={item.id} onClick={() => chooseLandingCategory(item.category, item.query)}>
            <item.icon size={31}/><b>{item.title}</b><small>{item.subtitle}</small>
          </button>)}
        </div>
      </section>

      <section className="nexus-showcase-grid">
        <article className="nexus-steam-promo" id="steam-topup-promo">
          <div className="nexus-steam-promo-copy"><h2>Пополнение Steam</h2><p>Быстро, безопасно<br/>и по выгодному курсу</p><button type="button" onClick={() => { setSteamPanelOpen(!steamPanelOpen); setShopSection(steamPanelOpen ? 'home' : 'steam'); }}>Пополнить баланс <ArrowRight size={15}/></button></div>
          <img src="/steam-mark.svg" alt="Steam" loading="lazy"/>
        </article>
        <section className="nexus-seller-ranking" id="seller-ranking" aria-label="Топ продавцов">
          <div className="nexus-ranking-heading"><div><small>NEXUS MARKETPLACE</small><h2>Топ продавцов</h2></div><Trophy size={22}/></div>
          {sellerRanking.length > 0 ? <div className="nexus-ranking-list">{sellerRanking.slice(0,3).map(shop=><button type="button" className={`nexus-ranking-item rank-${shop.rank}`} key={shop.id} onClick={()=>void openSellerProfile(shop.id,shop.telegram_id)}><span className={`nexus-ranking-place rank-award-${shop.rank}`} title={shop.rank===1?'Золотая корона':shop.rank===2?'Серебряный кубок':'Бронзовый кубок'}>{shop.rank===1?'👑':<Trophy size={21}/>}</span><span className="nexus-ranking-avatar">{shop.shop_image_url?<img src={imageSrc(shop.shop_image_url)} alt=""/>:<Store size={16}/>}</span><span className="nexus-ranking-name"><b>{shop.shop_name}</b><small>{shop.completed_sales.toLocaleString('ru-RU')} сделок</small></span><strong className="nexus-ranking-score">{shop.rating != null ? <><Star size={12} fill="currentColor"/> {shop.rating.toFixed(2)}{shop.review_count > 0 ? <small> · {shop.review_count}</small> : null}</> : <small>Новый магазин</small>}</strong></button>)}</div> : <p className="nexus-ranking-empty">Рейтинг появится здесь после первых подтверждённых продаж.</p>}
        </section>
      </section>
      </>}

      {steamPanelOpen && shopSection === 'steam' && <section id="steam-topup-form" className="nexus-steam-topup" aria-label="Форма пополнения Steam"><div className="nexus-steam-form-close"><span>ОФИЦИАЛЬНОЕ ПОПОЛНЕНИЕ NEXUS</span><button type="button" onClick={() => { setSteamPanelOpen(false); setShopSection('home'); }}>Свернуть <X size={14}/></button></div><div className="nexus-steam-topup-main"><div className="nexus-steam-brand"><span className="nexus-steam-logo" aria-hidden="true"><img src="/steam-mark.svg" alt="" /></span><div><small className="nexus-steam-official"><span>OFFICIAL DIGITAL SERVICE</span><ShieldCheck size={18} strokeWidth={2.5} /></small><h2>Пополни <span>Steam</span></h2><p>Пополнение через NEXUS Official</p></div></div><div className="nexus-steam-fields"><div className="admin-field"><label><UserRound size={16} strokeWidth={2.4} /> <span>Steam login</span></label><input value={steamLogin} onChange={e=>{setSteamLogin(e.target.value);setSteamQuote(null);}} placeholder="Твой Steam login" autoComplete="off"/></div><div className="admin-field"><label><Globe2 size={16} strokeWidth={2.4} /> <span>Регион аккаунта</span></label><select aria-label="Регион Steam" title={steamCatalog?.supported_regions?.length ? 'Регионы, разрешённые поставщиком' : 'Список регионов настраивается администратором'} value={steamRegion} onChange={e=>{setSteamRegion(e.target.value);setSteamQuote(null);}} disabled={!steamCatalog?.supported_regions?.length}><option value="">{steamCatalog?.supported_regions?.length ? 'Выберите регион' : 'Список регионов не настроен'}</option>{steamCatalog?.supported_regions?.map(region=><option key={region} value={region}>{region}</option>)}</select></div><div className="admin-field"><label><Coins size={16} strokeWidth={2.4} /> <span>Сумма пополнения ({steamCatalog?.currency || 'RUB'})</span></label><input type="number" min="1" step="1" value={steamAmount} onChange={e=>{setSteamAmount(e.target.value);setSteamQuote(null);}} placeholder="1000"/></div><div className="admin-field"><label><Ticket size={16} strokeWidth={2.4}/> <span>Промокод NEXUSPLAY</span></label><input value={steamPromoCode} onChange={e=>{setSteamPromoCode(e.target.value.toUpperCase());setSteamQuote(null);}} placeholder="Например, NEXUS10" autoComplete="off"/></div></div><div className="nexus-steam-actions"><button type="button" className="admin-submit" disabled={steamBusy || !steamCatalog?.supplier_ready || !steamLogin.trim() || !steamRegion || Number(steamAmount)<=0} onClick={()=>void quoteSteamTopup()}>{steamBusy ? 'Проверяем…' : <><Zap size={17} fill="currentColor" /> Рассчитать пополнение</>}</button>{steamCatalog?.supported_regions?.length ? <small>{steamCatalog.supplier_ready ? `Поддерживаемые регионы: ${steamCatalog.supported_regions.join(', ')}. Пароль Steam не запрашивается.` : `Список регионов загружен: ${steamCatalog.supported_regions.join(', ')}. Для расчёта необходимо подключить поставщика.`}</small> : <small className="muted">{steamCatalog?.message || 'Список регионов не настроен. Укажи коды, разрешённые твоим поставщиком, в backend/.env (STEAM_SUPPORTED_REGIONS). Не выбирай неподтверждённые регионы.'}</small>}</div>{steamQuote && <div className="nexus-steam-quote"><span>Поставщик: <b>{money(steamQuote.supplier_cost_minor,steamQuote.currency)}</b></span><span>Комиссия NEXUSPLAY ({steamQuote.rate_percent}%): <b>{money(steamQuote.commission_before_discount_minor,steamQuote.currency)}</b></span>{steamQuote.promo_discount_minor > 0 && <span>Скидка {steamQuote.promo_code}: <b>−{money(steamQuote.promo_discount_minor,steamQuote.currency)}</b></span>}<span>Комиссия после скидки: <b>{money(steamQuote.commission_minor,steamQuote.currency)}</b></span><span className="nexus-steam-total">Итого: <b>{money(steamQuote.total_minor,steamQuote.currency)}</b></span><button type="button" className="admin-toggle" disabled={steamBusy} onClick={()=>void createSteamTopupOrder()}>Создать заказ</button><small>Промокод уменьшает комиссию платформы, но не закупочную стоимость поставщика. Код проверяется при расчёте; окончательное списание лимита будет зафиксировано в подключённом checkout. Сейчас заказ создаётся как ожидающий оплаты: для автоматического запуска требуется платёжный провайдер и его подписанный webhook.</small></div>}{steamOrderMessage && <p className="notice">{steamOrderMessage}</p>}</div><div className="nexus-steam-side"><span>PLATFORM COMMISSION</span><b>Прозрачная цена</b><p>Стоимость поставщика и комиссия отображаются отдельно до оформления.</p><small>NEXUS OFFICIAL</small></div></section>}

      <section className="market-catalog" id="market-catalog">
        <div className="market-catalog-heading">
          <div className="market-catalog-title-group"><div className="market-section-kicker"><span/> NEXUS MARKETPLACE</div><h2>Маркет цифровых товаров</h2><p>Игры, ключи, пополнения и услуги от магазинов сообщества</p></div>
          <div className="market-catalog-count"><b>{visible.length}</b><span>объявлений найдено</span></div>
        </div>
        <div className="market-filter-panel">
          <div className="market-cats" role="group" aria-label="Категории товаров">
            {categories.map(c => <button key={c.id} className={category === c.id ? 'active' : ''} onClick={() => { setCategory(c.id); setSearch(''); setAutoOnly(false); setDeliveryFilter('all'); setSellerFilter('all'); setCurrencyFilter('all'); setMinimumPrice(''); setMaximumPrice(''); setPriceSort('default'); setFiltersOpen(false); setShopSection('market'); }}><c.icon size={14} />{c.label}</button>)}
          </div>
          <div className="market-filter-row">
            <label className="market-search"><Search size={17} /><input id="market-search-input" value={search} onChange={e => { setSearch(e.target.value); setShopSection('market'); }} placeholder="Поиск товаров по названию, магазину или описанию..." /></label>
            <button className={`market-auto-filter ${autoOnly ? 'active' : ''}`} onClick={() => { setAutoOnly(value => !value); setShopSection('market'); }} aria-pressed={autoOnly}><Zap size={14} /> Автовыдача <span className="filter-toggle" /></button>
            <button type="button" className={`market-filter-label market-filter-button ${filtersOpen ? 'active' : ''}`} onClick={() => setFiltersOpen(open => !open)} aria-expanded={filtersOpen} aria-controls="market-advanced-filters"><SlidersHorizontal size={15} /> Фильтры {activeAdvancedFilterCount > 0 && <span className="market-filter-count">{activeAdvancedFilterCount}</span>}</button>
          </div>
          {filtersOpen && <div className="market-advanced-filters" id="market-advanced-filters">
            <label className="market-advanced-field"><span>Способ выдачи</span><select value={deliveryFilter} onChange={e => setDeliveryFilter(e.target.value as 'all' | 'manual' | 'automatic')}><option value="all">Любой</option><option value="automatic">Автоматическая</option><option value="manual">Вручную</option></select></label>
            <label className="market-advanced-field"><span>Тип продавца</span><select value={sellerFilter} onChange={e => setSellerFilter(e.target.value as 'all' | 'official' | 'community')}><option value="all">Все магазины</option><option value="official">NEXUS Official</option><option value="community">Другие продавцы</option></select></label>
            <label className="market-advanced-field"><span>Валюта</span><select value={currencyFilter} onChange={e => setCurrencyFilter(e.target.value)}><option value="all">Все валюты</option>{catalogCurrencies.map(currency => <option key={currency} value={currency}>{currency}</option>)}</select></label>
            <label className="market-advanced-field"><span>Цена от</span><input type="number" min="0" step="0.01" value={minimumPrice} onChange={e => setMinimumPrice(e.target.value)} placeholder="Без минимума" /></label>
            <label className="market-advanced-field"><span>Цена до</span><input type="number" min="0" step="0.01" value={maximumPrice} onChange={e => setMaximumPrice(e.target.value)} placeholder="Без максимума" /></label>
            <label className="market-advanced-field market-advanced-sort"><span>Сортировка цены</span><select value={priceSort} onChange={e => setPriceSort(e.target.value as 'default' | 'asc' | 'desc')}><option value="default">По умолчанию</option><option value="asc">Сначала дешевле</option><option value="desc">Сначала дороже</option></select></label>
            <div className="market-advanced-actions"><span>{currencyFilter === 'all' && (minimumPrice || maximumPrice) ? 'Для фильтра цены сначала выбери валюту.' : currencyFilter === 'all' && priceSort !== 'default' ? 'Цены сортируются отдельно внутри каждой валюты.' : 'Фильтры применяются сразу.'}</span><button type="button" onClick={resetCatalogFilters}>Сбросить фильтры</button></div>
          </div>}
        </div>
        {pageMessage && <p className="notice">{pageMessage}</p>}
        <div className="market-results-line"><span>{search || category !== 'all' || autoOnly || activeAdvancedFilterCount > 0 ? 'Результаты поиска' : 'Популярные предложения'}</span><span>{visible.length} {visible.length === 1 ? 'предложение' : visible.length < 5 ? 'предложения' : 'предложений'}</span></div>
        <section className="market-products-grid">
          {visible.length === 0 ? <div className="market-empty-state">
            <div className="empty-icon"><ShoppingBag size={26} /></div>
            <h3>{catalog.length === 0 ? 'В каталоге пока нет товаров' : 'Ничего не найдено'}</h3>
            <p>{catalog.length === 0 ? 'Добавь первое предложение или загляни позже — новые товары появятся здесь после публикации.' : 'Попробуй изменить поисковый запрос или отключить часть фильтров.'}</p>
            {(search || category !== 'all' || autoOnly || activeAdvancedFilterCount > 0) && <button onClick={resetCatalogFilters}>Сбросить фильтры</button>}
          </div>  : visible.map((p, i) => <article className="market-product-card nexus-clickable-product" key={`${p.source}-${p.id}`} role="link" tabIndex={0} onClick={() => openProductDetail(p)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openProductDetail(p); } }}>
            <div className={`market-product-art art${i % 4}`}>
              {p.image_url ? <img src={imageSrc(p.image_url)} alt={p.title} loading="lazy" /> : <div className="market-art-fallback">{p.category === 'gaming' ? <Gamepad2 size={42} /> : p.category === 'services' ? <Zap size={42} /> : <Gift size={42} />}</div>}
              <button className={`nexus-favorite-button ${favoriteKeys.includes(`${p.source}-${p.id}`) ? 'active' : ''}`} onClick={e => { e.stopPropagation(); void toggleFavorite(p); }} aria-label="Добавить в избранное"><Heart size={16} fill={favoriteKeys.includes(`${p.source}-${p.id}`) ? 'currentColor' : 'none'} /></button><span className="market-product-category">{p.category === 'gaming' ? 'ИГРОВОЕ' : p.category === 'services' ? 'УСЛУГИ' : 'ЦИФРОВОЕ'}</span>
              <span className={`market-delivery-badge ${p.delivery_type === 'automatic' ? 'auto' : ''}`}>{p.delivery_type === 'automatic' ? <><Zap size={11} /> Автовыдача</> : <><Clock3 size={11} /> Вручную</>}</span>
            </div>
            <div className="market-product-info">
              <div className="market-product-seller">{(p.source === 'store' ? officialStoreProfile.shop_image_url : p.seller_shop_image_url) ? <img className="market-seller-avatar" src={imageSrc(p.source === 'store' ? officialStoreProfile.shop_image_url : (p.seller_shop_image_url || ''))} alt=""/> : <span className="seller-dot" />}<span className="nexus-store-name">{p.source === 'store' ? (officialStoreProfile.shop_name || 'NEXUS Store') : (p.seller_shop_name || 'Продавец NEXUS')}</span>{p.source === 'store' && <span className="nexus-official-badge" title="Официальный магазин платформы"><ShieldCheck size={15}/> <span>Официальный магазин NEXUS PLAYER</span></span>}{(p.seller_review_count || 0) > 0 && <span className="nexus-seller-rating"><Star size={12} fill="currentColor" /> {p.seller_rating} · {p.seller_review_count}</span>}</div>
              {parseProductDetails(p.product_details).filter(([label,value]) => ['Платформа','Регион'].includes(label) && value.trim()).slice(0,2).length > 0 && <div className="nexus-product-meta-chips">{parseProductDetails(p.product_details).filter(([label,value]) => ['Платформа','Регион'].includes(label) && value.trim()).slice(0,2).map(([label,value]) => <span key={label}>{value}</span>)}</div>}
              <h3>{p.title}</h3>
              <p>{p.description || 'Описание предложения пока не добавлено.'}</p>
              <small className={`market-stock-label ${productAvailableStock(p) <= 0 ? 'out' : ''}`}>{productAvailableStock(p) > 0 ? `В наличии: ${productAvailableStock(p)} шт.` : 'Нет в наличии'}</small>
              <div className="market-product-footer"><div><small>ЦЕНА</small><b>{money(p.price_minor, p.currency)}</b></div>{!isAccountTopup(p) && <button disabled={productAvailableStock(p) <= 0 && !(cart[`${p.source}-${p.id}`] || 0)} className={(cart[`${p.source}-${p.id}`] || 0) > 0 ? 'in-cart' : ''} onClick={e => { e.stopPropagation(); toggleCartProduct(p); }} aria-label={(cart[`${p.source}-${p.id}`] || 0) > 0 ? `Удалить ${p.title} из корзины` : `Добавить ${p.title} в корзину`}>{(cart[`${p.source}-${p.id}`] || 0) > 0 ? <><CheckCircle2 size={17} /><span>В корзине</span></> : productAvailableStock(p) <= 0 ? <><XCircle size={17} /><span>Нет в наличии</span></> : <><Plus size={17} /><span>В корзину</span></>}</button>}</div>
              <button className="product-card-open-hint" type="button" onClick={e => { e.stopPropagation(); openProductDetail(p); }}>Подробнее <ChevronRight size={14}/></button>
            </div>
          </article>)}
        </section>
      </section>
    </>}

    {tab === 'seller' && <section className="panel-page">
      <div className="panel-heading"><span className="admin-badge">SELLER CENTER</span><h2>Кабинет продавца</h2><p>Создай магазин и размещай товары на NEXUS.</p></div>
      {(!hasSession || needsRegistration) && <div className="nexus-seller-welcome">
        <div className="admin-card nexus-seller-onboarding"><div className="nexus-seller-onboarding-icon"><Store size={26}/></div><div><span className="nexus-seller-eyebrow">СТАРТ ПРОДАЖ НА NEXUSPLAY</span><h3>Открой свой магазин и найди покупателей</h3><p className="muted">Создай NEXUS ID, отправь заявку и после одобрения публикуй игровые товары в собственной витрине.</p><button type="button" className="admin-submit" onClick={() => { setTab('profile'); setPageMessage(''); }}>Войти или создать NEXUS ID</button></div></div>
        <div className="nexus-seller-steps"><article><span>01</span><b>Создай аккаунт</b><p>Войди через NEXUS ID — он нужен для управления магазином.</p></article><article><span>02</span><b>Подай заявку</b><p>Укажи название и описание своего магазина для проверки.</p></article><article><span>03</span><b>Оформи витрину</b><p>После одобрения добавляй товары и настраивай страницу магазина.</p></article></div>
        <div className="nexus-seller-benefits"><div><b>Своя витрина</b><span>Отдельная страница магазина</span></div><div><b>Управление товарами</b><span>Публикация и контроль предложений</span></div><div><b>Статистика</b><span>Просмотры и продажи в кабинете</span></div></div>
      </div>}
      {currentUser?.seller?.status === 'approved' && <>
        <section className="admin-card nexus-seller-analytics">
          <div className="status-line"><div><small className="auth-section-kicker">SELLER INSIGHTS</small><h3>Статистика магазина</h3></div><select aria-label="Период статистики" value={sellerAnalyticsDays} onChange={e=>setSellerAnalyticsDays(Number(e.target.value) as 7|30|90)}><option value={7}>7 дней</option><option value={30}>30 дней</option><option value={90}>90 дней</option></select></div>
          {sellerAnalyticsLoading ? <p className="muted">Обновляем показатели…</p> : sellerAnalytics ? <>
            <div className="nexus-metric-grid">
              <div><small>Товары</small><b>{sellerAnalytics.active_products_count}/{sellerAnalytics.products_count}</b></div>
              <div><small>Завершённые продажи</small><b>{sellerAnalytics.completed_sales}</b></div>
              <div><small>Просмотры карточек</small><b>{sellerAnalytics.total_product_views}</b></div>
            </div>
            <div className="nexus-analytics-revenue"><b>Выручка за {sellerAnalytics.period_days} дней</b><div>{Object.entries(sellerAnalytics.revenue_by_currency).length ? Object.entries(sellerAnalytics.revenue_by_currency).map(([currency,amount])=><span key={currency}>{money(amount,currency)}</span>) : <span className="muted">Пока нет завершённых продаж</span>}</div></div>
            <small className="muted">{sellerAnalytics.note}</small>
            {sellerAnalytics.products.length > 0 && <div className="nexus-analytics-products">{sellerAnalytics.products.slice(0,5).map(product=><div key={product.id}><b>{product.title}</b><span>{product.views} просмотров · {product.completed_sales} продаж </span></div>)}</div>}
          </> : <p className="muted">Статистика появится после публикации товаров и открытия их карточек.</p>}
        </section>
      </>}
      {accountReady && !currentUser && <div className="admin-card"><p className="muted">Загружаем твой профиль...</p></div>}
      {accountReady && currentUser && !currentUser.seller && <div className="admin-card">
        <h3>Открыть свой магазин</h3>
        <p className="muted">Заявка попадёт администратору на проверку. Размещение товаров станет доступно после одобрения.</p>
        <form className="admin-form" onSubmit={submitSellerApplication}>
          <div className="admin-field"><label>Название магазина</label><input value={shopName} onChange={e => setShopName(e.target.value)} minLength={2} maxLength={80} placeholder="Например, Digital Store" required /></div>
          <div className="admin-field"><label>Описание магазина</label><textarea value={shopDescription} onChange={e => setShopDescription(e.target.value)} maxLength={2000} placeholder="Расскажи покупателям о своём магазине..." /></div>
          <button className="admin-submit" disabled={sellerSaving}>{sellerSaving ? 'Отправляем...' : 'Отправить заявку'}</button>
        </form>
      </div>}
      {accountReady && currentUser?.seller && <div className="admin-card seller-status-card">
        <div className="status-line"><div><small>ВАШ МАГАЗИН</small><h3>{currentUser.seller.shop_name}</h3></div><span className={`status-pill status-${currentUser.seller.status}`}>{statusText(currentUser.seller.status)}</span></div>
        {currentUser.seller.status === 'pending' && <p className="muted">Заявка проверяется администрацией. Вы сможете добавлять товары после одобрения.</p>}
        {currentUser.seller.status === 'rejected' && <>
          <p className="muted">Заявка отклонена. Проверь описание и название магазина, затем подай её повторно.</p>
          <form className="admin-form" onSubmit={submitSellerApplication}>
            <div className="admin-field"><label>Название магазина</label><input value={shopName} onChange={e => setShopName(e.target.value)} minLength={2} maxLength={80} placeholder={currentUser.seller.shop_name} required /></div>
            <div className="admin-field"><label>Описание магазина</label><textarea value={shopDescription} onChange={e => setShopDescription(e.target.value)} maxLength={2000} placeholder="Обнови описание..." /></div>
            <button className="admin-submit" disabled={sellerSaving}>Отправить повторно</button>
          </form>
        </>}
        {currentUser.seller.status === 'suspended' && <p className="muted">Работа магазина приостановлена. Обратись в поддержку площадки.</p>}
      </div>}
      {currentUser?.seller?.status === 'approved' && <>
        <div className="admin-card seller-shop-settings-card">
          <div className="seller-shop-settings-heading"><div><small>ОФОРМЛЕНИЕ МАГАЗИНА</small><h3>{currentUser.seller.shop_name}</h3></div><span className="status-pill status-approved">Магазин одобрен</span></div>
          <div className="seller-shop-photo-row"><div className="seller-shop-photo-preview">{shopImagePreview || currentUser.seller.shop_image_url ? <img src={shopImagePreview || imageSrc(currentUser.seller.shop_image_url)} alt="Фотография магазина"/> : <Store size={28}/>}</div><div className="seller-shop-photo-actions"><b>Фотография магазина</b><small>Отдельно от фото профиля и обложек товаров. JPG, PNG или WEBP, до 5 МБ.</small><label className="admin-toggle seller-file-button">{shopImageSaving ? 'Загрузка…' : 'Загрузить фото магазина'}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={shopImageSaving} onChange={e => { void uploadShopImage(e.target.files?.[0]); e.currentTarget.value = ''; }}/></label>{currentUser.seller.shop_image_url && <button type="button" className="review-reject" disabled={shopImageSaving} onClick={() => void removeShopImage()}>Удалить фото</button>}</div></div>
          <div className="admin-field"><label>Описание магазина</label><textarea value={shopProfileDescription} onChange={e => setShopProfileDescription(e.target.value)} maxLength={2000} placeholder="Расскажи покупателям о магазине, специализации и условиях работы…"/></div>
          <section className="nexus-public-profile-preview" aria-label="Предпросмотр публичного профиля">
            <div className="nexus-public-profile-preview-heading"><b>Предпросмотр публичного профиля</b><small>Так описание и фото магазина будут выглядеть для посетителей</small></div>
            <div className="nexus-public-profile-preview-body"><span className="nexus-public-profile-preview-avatar">{currentUser.seller.shop_image_url ? <img src={imageSrc(currentUser.seller.shop_image_url)} alt=""/> : <Store size={22}/>}</span><div><b>{currentUser.seller.shop_name}</b><p>{shopProfileDescription.trim() || 'Здесь появится описание твоего магазина.'}</p></div></div>
          </section>
          <button type="button" className="admin-submit" disabled={sellerSaving} onClick={() => void saveShopDescription()}>{sellerSaving ? 'Сохраняем…' : 'Сохранить публичный профиль'}</button>
          <button type="button" className="admin-toggle" onClick={() => void openSellerProfile(currentUser.seller?.id, currentUser.telegram_id)}>Посмотреть публичную страницу магазина <ChevronRight size={14}/></button>
        </div>
        <div className="admin-card"><h3>Добавить товар</h3><p className="muted">Каждый новый товар проходит модерацию и изначально скрыт от покупателей.</p>
          <form className="admin-form" onSubmit={submitSellerProduct}>
            <div className="admin-field"><label>Название товара</label><input value={listingTitle} onChange={e => setListingTitle(e.target.value)} minLength={2} maxLength={160} required placeholder="Название товара" /></div>
            <div className="admin-field"><label>Категория</label><select value={listingCategory} onChange={e => setListingCategory(e.target.value)}><option value="digital">Цифровые товары</option><option value="gaming">Игровые товары</option><option value="services">Услуги</option></select></div>
            <div className="admin-field"><label>Тип предложения</label><select value={listingType} onChange={e=>setListingType(e.target.value)}><option value="account">Игровой аккаунт</option><option value="account_topup">Пополнение аккаунта</option><option value="digital_key">Цифровой ключ / код</option><option value="gift_card">Подарочная карта</option><option value="service">Услуга</option><option value="other">Другое</option></select></div>
            <div className="seller-type-fields">
              <div className="admin-field"><label>{listingType === 'account_topup' ? 'Игра / сервис' : 'Платформа'}</label><input value={listingDetails.platform} onChange={e=>setListingDetails(v=>({...v,platform:e.target.value}))} placeholder="Steam, Xbox, PlayStation…" required/></div>
              {(listingType === 'account' || listingType === 'account_topup' || listingType === 'digital_key' || listingType === 'gift_card') && <div className="admin-field"><label>{listingType === 'digital_key' ? 'Регион активации' : 'Регион'}</label><select value={PRODUCT_REGIONS.some(([key])=>key === listingDetails.region) ? listingDetails.region : 'Other'} onChange={e=>{const region=e.target.value;setTopupRegionCustom(region==='Other'?'':topupRegionCustom);setListingDetails(v=>({...v,region,...(listingType==='gift_card'?{card_currency:defaultGiftCardCurrency(region)}:{})}));}}>{PRODUCT_REGIONS.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>{listingDetails.region === 'Other' || (!PRODUCT_REGIONS.some(([key])=>key===listingDetails.region) && listingDetails.region) ? <input value={topupRegionCustom || (listingDetails.region === 'Other' ? '' : listingDetails.region)} onChange={e=>{setTopupRegionCustom(e.target.value);setListingDetails(v=>({...v,region:e.target.value}));}} placeholder="Укажи регион" required/> : null}</div>}
              {listingType === 'gift_card' && <><div className="admin-field"><label>Номинал карты</label><input type="number" min="0.01" step="0.01" value={listingDetails.denomination} onChange={e=>setListingDetails(v=>({...v,denomination:e.target.value}))} placeholder="Например, 20" required/></div><div className="admin-field"><label>Валюта карты</label><select value={listingDetails.card_currency || defaultGiftCardCurrency(listingDetails.region)} onChange={e=>setListingDetails(v=>({...v,card_currency:e.target.value}))}>{giftCardCurrenciesForRegion(listingDetails.region).map(currency=><option key={currency} value={currency}>{currency}</option>)}</select><small className="muted">Валюта подставляется по региону, но её можно изменить, если для этой карты доступно несколько вариантов.</small></div></>}
              {listingType === 'account_topup' && <div className="nexus-currency-seller-fields"><div className="nexus-currency-seller-heading"><b>Валютное предложение</b><small>Задай собственную цену — рыночный курс не меняет стоимость твоего объявления.</small></div><div className="seller-type-fields"><div className="admin-field"><label>Код валюты</label><select value={['RUS','GEM','COI','COIN','POINT','CRED','USD','EUR'].includes(topupCurrencyCode) ? topupCurrencyCode : 'CUSTOM'} onChange={e=>setTopupCurrencyCode(e.target.value === 'CUSTOM' ? (topupCurrencyCustom.toUpperCase() || 'RUS') : e.target.value)}><option value="RUS">RUS — стандартный</option><option value="GEM">GEM</option><option value="COI">COI</option><option value="COIN">COIN</option><option value="POINT">POINT</option><option value="CRED">CRED</option><option value="USD">USD</option><option value="EUR">EUR</option><option value="CUSTOM">Другой код…</option></select>{!['RUS','GEM','COI','COIN','POINT','CRED','USD','EUR'].includes(topupCurrencyCode) && <input value={topupCurrencyCustom || topupCurrencyCode} maxLength={3} onChange={e=>{setTopupCurrencyCustom(e.target.value.toUpperCase());setTopupCurrencyCode(e.target.value.toUpperCase());}} placeholder="Три символа" required/>}</div><div className="admin-field"><label>Доступный баланс</label><input type="number" min="0.01" step="0.01" value={topupStock} onChange={e=>setTopupStock(e.target.value)} placeholder="1000" required/><small className="muted">Общий доступный баланс валюты для всех заказов.</small></div><div className="admin-field"><label>Цена за 1 единицу, ₽</label><input type="number" min="0.01" step="0.01" value={listingPrice} onChange={e=>setListingPrice(e.target.value)} placeholder="1.25" required/></div><div className="admin-field"><label>Минимальный заказ</label><input type="number" min="0.01" step="0.01" value={topupMinimum} onChange={e=>setTopupMinimum(e.target.value)} placeholder="10" required/></div></div><small className="muted">Цена указывается как сумма, которую ты хочешь получить за единицу. К сумме покупателя добавляется комиссия NEXUS 5% от итогового платежа. Оплата и выплаты требуют подключённого платёжного провайдера.</small></div>}
              {listingType === 'account' && <div className="admin-field"><label>Уровень / характеристики аккаунта</label><input value={listingDetails.level} onChange={e=>setListingDetails(v=>({...v,level:e.target.value}))} placeholder="Уровень, игры, ограничения…"/></div>}
            </div>
            <div className="admin-field"><label>Подробное описание <span className="optional-field-note">необязательно</span></label><textarea value={listingDescription} onChange={e => setListingDescription(e.target.value)} maxLength={5000} placeholder="Расскажи о товаре, его особенностях и составе..." /></div>
            <details className="seller-optional-fields">
              <summary><span>Дополнительная информация</span><small>Все поля необязательные</small></summary>
              <div className="seller-optional-fields-grid">
                <div className="admin-field"><label>Условия покупки</label><textarea value={listingExtra.purchase_conditions} onChange={e => setListingExtra(v => ({...v, purchase_conditions: e.target.value}))} maxLength={5000} placeholder="Что нужно знать перед покупкой?" /></div>
                <div className="admin-field"><label>Способ получения товара</label><textarea value={listingExtra.delivery_method_details} onChange={e => setListingExtra(v => ({...v, delivery_method_details: e.target.value}))} maxLength={3000} placeholder="Как и где покупатель получит товар?" /></div>
                <div className="admin-field"><label>Сроки выполнения заказа</label><textarea value={listingExtra.fulfillment_time} onChange={e => setListingExtra(v => ({...v, fulfillment_time: e.target.value}))} maxLength={2000} placeholder="Например, обычно в течение 15–30 минут" /></div>
                <div className="admin-field"><label>Гарантии продавца</label><textarea value={listingExtra.seller_guarantees} onChange={e => setListingExtra(v => ({...v, seller_guarantees: e.target.value}))} maxLength={3000} placeholder="Какие гарантии ты предоставляешь?" /></div>
                <div className="admin-field"><label>Правила возврата</label><textarea value={listingExtra.return_policy} onChange={e => setListingExtra(v => ({...v, return_policy: e.target.value}))} maxLength={3000} placeholder="Опиши условия возврата, если они предусмотрены" /></div>
                <div className="admin-field"><label>Дополнительные инструкции</label><textarea value={listingExtra.additional_instructions} onChange={e => setListingExtra(v => ({...v, additional_instructions: e.target.value}))} maxLength={3000} placeholder="Другие важные детали для покупателя" /></div>
              </div>
            </details>
            {listingType !== 'account_topup' && <div className="admin-field"><label>Цена, ₽</label><input type="number" min="0.01" step="0.01" value={listingPrice} onChange={e => setListingPrice(e.target.value)} placeholder="990" required /></div>}
            <div className="admin-field seller-cover-field"><label>Фотография товара <span className="optional-field-note">одна обложка</span></label><label className="seller-image-upload">{listingCoverDataUrl ? <img src={listingCoverDataUrl} alt="Предпросмотр обложки товара"/> : <span><Plus size={20}/> Выбрать фотографию</span>}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={async e => { const file=e.target.files?.[0]; if(file){ try { setListingCoverDataUrl(await readImageDataUrl(file)); } catch(error) { setPageMessage((error as Error).message); } } e.currentTarget.value=''; }}/></label>{listingCoverDataUrl && <button type="button" className="review-reject" onClick={() => setListingCoverDataUrl('')}>Убрать фотографию</button>}<small className="muted">JPG, PNG или WEBP · до 5 МБ. Только одна фотография на объявление.</small></div>
            <div className="admin-field"><label>Способ выдачи</label><select value={listingDelivery} onChange={e => setListingDelivery(e.target.value)}><option value="manual">Вручную</option><option value="automatic">Автоматически</option></select></div>
            {listingType !== 'account_topup' && listingDelivery === 'manual' && <div className="admin-field"><label>Доступный остаток, шт.</label><input type="number" min="1" max="100000" step="1" value={listingStockQuantity} onChange={e=>setListingStockQuantity(e.target.value)} placeholder="1" required/><small className="muted">Укажи, сколько единиц реально есть в наличии. Для одного уникального аккаунта или единственного товара укажи 1 — второй раз добавить его в корзину не получится.</small></div>}
           {listingDelivery === 'automatic' && <div className="admin-field"><label>Запас автоматической выдачи</label><textarea value={listingAutoDeliveryItems} onChange={e=>setListingAutoDeliveryItems(e.target.value)} rows={5} placeholder={'Один ключ, код или текст выдачи на строку'} /><small className="muted">Каждая непустая строка выдаётся одному покупателю после подтверждения оплаты. Количество остатка считается по строкам. Не добавляй сюда пароли от личных аккаунтов.</small></div>}
            <button className="admin-submit" disabled={listingSaving}>{listingSaving ? 'Отправляем...' : 'Отправить на модерацию'}</button>
          </form>
        </div>
        <div className="admin-card"><h3>Мои товары ({sellerProducts.length})</h3>
          <div className="admin-products">{sellerProducts.length === 0 ? <p className="muted">Пока товаров нет.</p> : sellerProducts.map(p => <div className="admin-product seller-product-row" key={p.id}>
            <div><b>{p.title}</b><small>{money(p.price_minor, p.currency)} · Остаток: {p.delivery_type === 'automatic' ? `${p.stock_quantity ?? 0} кодов` : `${p.stock_quantity ?? 1} шт.`} · {productStatusText(p.moderation_status)}</small></div>
            <div className="admin-product-actions seller-product-actions"><label className="seller-action-button seller-action-upload seller-inline-file"><ImagePlus size={14}/>{p.image_url ? 'Заменить фото' : 'Добавить фото'}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => { const file=e.target.files?.[0]; void changeProductCover(p,file); e.currentTarget.value=''; }}/></label>{p.image_url && <button type="button" className="seller-action-button seller-action-remove" onClick={() => void removeProductCover(p)}><ImageOff size={14}/>Убрать фото</button>}<button type="button" className="seller-action-button seller-action-edit" onClick={() => void editSellerProduct(p)}><Pencil size={14}/>Редактировать</button><button type="button" className="seller-action-button seller-action-delete" onClick={() => void deleteSellerProduct(p)}><Trash2 size={14}/>Удалить</button>{p.moderation_status === 'approved' && <button type="button" className="seller-action-button seller-action-publish" onClick={() => void toggleSellerProduct(p)}>{p.active ? <><EyeOff size={14}/>Снять с публикации</> : <><Eye size={14}/>Опубликовать</>}</button>}{p.moderation_status !== 'approved' && <span className="status-pill status-pending">{productStatusText(p.moderation_status)}</span>}</div>
          </div>)}</div>
        </div>
      </>}
      {pageMessage && <p className="notice">{pageMessage}</p>}
    </section>}

    {tab === 'storefront' && <section className="public-store-page cartpage">
      <button className="product-back-button" onClick={goBackToPreviousPage}><ArrowLeft size={16}/> Назад</button>
      {sellerProfileLoading ? <div className="admin-card"><p className="muted">Загружаем магазин…</p></div> : selectedSellerProfile ? <>
        <header className="public-store-hero">
          <div className="public-store-avatar">{selectedSellerProfile.shop_image_url ? <img src={imageSrc(selectedSellerProfile.shop_image_url)} alt={`Магазин ${selectedSellerProfile.shop_name}`}/> : <Store size={34}/>}</div>
          <div className="public-store-heading"><small>NEXUS MARKETPLACE · МАГАЗИН ПРОДАВЦА</small><h1>{selectedSellerProfile.shop_name}</h1>
            <div className="public-store-rating">{selectedSellerProfile.rating !== null ? <><span className="store-rating-stars">{'★'.repeat(Math.round(selectedSellerProfile.rating))}{'☆'.repeat(5-Math.round(selectedSellerProfile.rating))}</span><b>{selectedSellerProfile.rating.toFixed(2)}</b></> : <span>Пока нет оценок</span>}<span>· {selectedSellerProfile.review_count} отзывов</span></div>
            <div className="nexus-store-status-row">
              {selectedSellerProfile.verified_shop && <span className="nexus-verified-shop"><BadgeCheck size={15}/> Подтверждённый магазин</span>}
              {selectedSellerProfile.rank_award && <span className={`nexus-rank-award rank-${selectedSellerProfile.rank}`} title={selectedSellerProfile.rank===1?'Золотая корона':selectedSellerProfile.rank===2?'Серебряный кубок':'Бронзовый кубок'}>{selectedSellerProfile.rank === 1 ? '👑' : <Trophy size={14}/>} {selectedSellerProfile.rank === 1 ? '1 место · золото' : selectedSellerProfile.rank === 2 ? '2 место · серебро' : '3 место · бронза'}</span>}

              <span className="nexus-store-xp">{(selectedSellerProfile.xp || 0).toLocaleString('ru-RU')} XP · {selectedSellerProfile.completed_sales || 0} продаж</span>
            </div>
            <div className="nexus-store-follow-row"><span><Users size={15}/> {selectedSellerProfile.follower_count || 0} подписчиков</span><button type="button" className="admin-submit" disabled={subscriptionBusy || currentUser?.telegram_id === selectedSellerProfile.telegram_id} onClick={()=>void toggleShopSubscription()}><UserPlus size={15}/>{subscriptionBusy ? 'Сохраняем…' : followingIds.includes(selectedSellerProfile.id) ? 'Вы подписаны' : 'Подписаться'}</button></div>
          </div>
        </header>
        <section className="admin-card public-store-description"><h2>О магазине</h2><p>{selectedSellerProfile.description.trim() || 'Продавец пока не добавил описание магазина.'}</p></section>
        <section className="public-store-products"><div className="public-store-section-heading"><div><small>ВИТРИНА ПРОДАВЦА</small><h2>Товары магазина</h2></div><span>{marketplaceProducts.filter(item => item.seller_id === selectedSellerProfile.id || item.seller_telegram_id === selectedSellerProfile.telegram_id).length} предложений</span></div>
          {marketplaceProducts.filter(item => item.seller_id === selectedSellerProfile.id || item.seller_telegram_id === selectedSellerProfile.telegram_id).length ? <div className="market-products-grid">{marketplaceProducts.filter(item => item.seller_id === selectedSellerProfile.id || item.seller_telegram_id === selectedSellerProfile.telegram_id).map(item => {const product={...item,source:'marketplace' as const};return <article className="market-product-card nexus-clickable-product" key={item.id} role="link" tabIndex={0} onClick={() => openProductDetail(product)}><div className="market-product-art">{item.image_url ? <img src={imageSrc(item.image_url)} alt={item.title}/> : <div className="market-art-fallback"><Gift size={38}/></div>}<span className="market-product-category">{item.category==='gaming'?'ИГРОВОЕ':item.category==='services'?'УСЛУГИ':'ЦИФРОВОЕ'}</span></div><div className="market-product-info"><div className="market-product-seller"><span className="seller-dot"/><span className="nexus-store-name">{selectedSellerProfile.shop_name}</span></div><h3>{item.title}</h3><p>{item.description || 'Описание пока не добавлено.'}</p><small className={`market-stock-label ${(item.stock_quantity ?? 0) <= 0 ? 'out' : ''}`}>{(item.stock_quantity ?? 0) > 0 ? `В наличии: ${item.stock_quantity} шт.` : 'Нет в наличии'}</small><div className="market-product-footer"><div><small>ЦЕНА</small><b>{money(item.price_minor,item.currency)}</b></div>{!isAccountTopup(product) && <button type="button" disabled={(item.stock_quantity ?? 0)<=0 && !(cart[`marketplace-${item.id}`] || 0)} className={(cart[`marketplace-${item.id}`] || 0)>0?'in-cart':''} onClick={e=>{e.stopPropagation();toggleCartProduct(product);}}>{(cart[`marketplace-${item.id}`] || 0)>0?'✓ В корзине':(item.stock_quantity ?? 0)<=0?'Нет в наличии':'В корзину'}</button>}</div><button type="button" className="product-card-open-hint" onClick={e=>{e.stopPropagation();openProductDetail(product);}}>Подробнее <ChevronRight size={14}/></button></div></article>})}</div> : <p className="muted">У этого магазина пока нет опубликованных товаров.</p>}
        </section>
        <section className="admin-card public-store-reviews"><div className="public-store-section-heading"><div><small>ОТЗЫВЫ ПОКУПАТЕЛЕЙ</small><h2>Рейтинг и отзывы</h2></div><span>{selectedSellerProfile.review_count} всего</span></div>
          {selectedSellerProfile.reviews.length ? <div className="public-store-review-list">{selectedSellerProfile.reviews.map(review => <article className="public-store-review" key={review.id}><div className="public-store-review-top"><div className="public-store-review-person"><span className="public-store-review-avatar">{review.buyer_avatar_url ? <img src={imageSrc(review.buyer_avatar_url)} alt=""/> : <UserRound size={14}/>}</span><b>{review.buyer_label}</b></div><time>{new Date(review.created_at).toLocaleDateString('ru-RU')}</time></div><div className="public-store-review-stars" aria-label={`${review.rating} из 5 звёзд`}>{'★'.repeat(review.rating)}{'☆'.repeat(5-review.rating)}</div><p>{review.comment.trim() || 'Покупатель оставил оценку без комментария.'}</p><small>{review.verified_purchase ? 'Покупка подтверждена · сделка #' + review.deal_id : 'Отзыв покупателя'}</small></article>)}</div> : <p className="muted">Отзыв можно оставить после завершения покупки через NEXUS Safe Deal. Пока отзывов нет.</p>}
        </section>
      </> : <div className="admin-card"><p className="muted">Не удалось загрузить магазин.</p></div>}
      {pageMessage && <p className="notice">{pageMessage}</p>}
    </section>}

    {selectedProduct && (tab === 'shop' || tab === 'product') && <div className="nexus-listing-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) { setSelectedProduct(null); if (tab === 'product') setTab('shop'); } }}>
      <section className="product-detail-page nexus-listing-modal" role="dialog" aria-modal="true" aria-labelledby="nexus-listing-title">
      <button type="button" className="nexus-listing-modal-close" aria-label="Закрыть объявление" onClick={() => { setSelectedProduct(null); if (tab === 'product') setTab('shop'); }}><X size={18}/></button>
      <div className={`product-detail-layout ${selectedProduct.image_url && !detailImageFailed ? 'has-cover' : 'no-cover'} ${selectedProduct.category === 'gaming' ? 'is-game-product' : ''}`}>
        <div className="nexus-listing-left-column">
        {selectedProduct.image_url && !detailImageFailed ? <div className="product-detail-media" style={{'--product-cover': `url("${imageSrc(selectedProduct.image_url)}")`} as any}>
          <img
            src={imageSrc(selectedProduct.image_url)}
            alt={selectedProduct.title}
            crossOrigin={selectedProduct.image_url.startsWith('/uploads/') ? 'anonymous' : undefined}
            onLoad={e => { if (imageLooksLikeEmptyCover(e.currentTarget)) setDetailImageFailed(true); }}
            onError={() => setDetailImageFailed(true)}
          />
        </div> : <div className="nexus-listing-cover-fallback" aria-label="Обложка товара не загружена">
          <span className="nexus-listing-cover-icon">{selectedProduct.category === 'gaming' ? <Gamepad2 size={42}/> : selectedProduct.category === 'services' ? <Zap size={42}/> : <Gift size={42}/>}</span>
          <b>{selectedProduct.title}</b>
          <small>NEXUS MARKETPLACE</small>
        </div>}
      {selectedProduct.description?.trim() && <section className="product-detail-description product-detail-description-main"><div className="product-detail-section-heading"><span className="product-detail-section-icon"><FileText size={17}/></span><div><small>О ТОВАРЕ</small><h2>Подробное описание</h2></div></div><p>{selectedProduct.description.trim()}</p></section>}
      {parseProductDetails(selectedProduct.product_details).some(([label,value]) => label.trim() && value.trim()) && <section className="product-detail-description"><div className="product-detail-section-heading"><span className="product-detail-section-icon"><ClipboardList size={17}/></span><div><small>ХАРАКТЕРИСТИКИ</small><h2>{productTypeName(selectedProduct.product_type)}</h2></div></div><div className="nexus-product-detail-facts">{parseProductDetails(selectedProduct.product_details).filter(([label,value]) => label.trim() && value.trim()).map(([label,value])=><div key={label}><span>{label}</span><b>{value}</b></div>)}</div></section>}
      {[
        ['Условия покупки', selectedProduct.purchase_conditions],
        ['Способ получения товара', selectedProduct.delivery_method_details],
        ['Сроки выполнения заказа', selectedProduct.fulfillment_time],
        ['Гарантии продавца', selectedProduct.seller_guarantees],
        ['Правила возврата', selectedProduct.return_policy],
        ['Дополнительные инструкции', selectedProduct.additional_instructions],
      ].some(([, value]) => typeof value === 'string' && value.trim()) && <section className="product-detail-description product-detail-seller-info">
        <div className="product-detail-section-heading"><span className="product-detail-section-icon"><ClipboardList size={17}/></span><div><small>ВАЖНЫЕ УСЛОВИЯ</small><h2>Информация от продавца</h2></div></div>
        <div className="product-detail-info-grid">
          {[
            ['Условия покупки', selectedProduct.purchase_conditions],
            ['Способ получения товара', selectedProduct.delivery_method_details],
            ['Сроки выполнения заказа', selectedProduct.fulfillment_time],
            ['Гарантии продавца', selectedProduct.seller_guarantees],
            ['Правила возврата', selectedProduct.return_policy],
            ['Дополнительные инструкции', selectedProduct.additional_instructions],
          ].filter(([, value]) => typeof value === 'string' && value.trim()).map(([label, value]) => <section className="product-detail-info-item" key={String(label)}><h3>{label}</h3><p>{String(value).trim()}</p></section>)}
        </div>
      </section>}
      <div className="product-detail-meta product-detail-meta-bottom"><span>Категория: {selectedProduct.category === 'gaming' ? 'Игровые' : selectedProduct.category === 'services' ? 'Услуги' : 'Цифровые товары'}</span><span>Валюта: {selectedProduct.currency}</span></div>

        </div>
        <div className="nexus-listing-right-column">
          <div className="nexus-listing-purchase-heading"><small>NEXUS MARKETPLACE</small><span>ОБЪЯВЛЕНИЕ ПРОДАВЦА</span></div>
          <div className="product-detail-main">
          <div className="product-detail-kicker-row">
            <div className="product-detail-kicker">{selectedProduct.category === 'gaming' ? 'ИГРОВОЙ ТОВАР' : selectedProduct.category === 'services' ? 'УСЛУГА' : 'ЦИФРОВОЙ ТОВАР'}</div>
            <span className={`product-detail-delivery-chip ${selectedProduct.delivery_type === 'automatic' ? 'auto' : ''}`}>
              {selectedProduct.delivery_type === 'automatic' ? <><Zap size={12}/> Автоматическая выдача</> : <><Clock3 size={12}/> Способ получения: вручную</>}
            </span>
          </div>
          <h1 id="nexus-listing-title">{selectedProduct.title}</h1>
          {selectedProduct.category === 'gaming' && parseProductDetails(selectedProduct.product_details).length > 0 && <div className="nexus-game-meta-strip">{parseProductDetails(selectedProduct.product_details).filter(([label]) => ['Платформа','Регион','Номинал / сумма'].includes(label)).map(([label,value]) => <span key={label}><small>{label}</small><b>{value}</b></span>)}</div>}
          <div className="product-detail-price">{money(selectedProduct.price_minor, selectedProduct.currency)}</div>
          <div className={`product-detail-stock ${productAvailableStock(selectedProduct) <= 0 ? 'out' : ''}`}>{productAvailableStock(selectedProduct) > 0 ? `В наличии: ${productAvailableStock(selectedProduct)} шт.` : 'Нет в наличии'}</div>
          <button type="button" className="product-detail-seller seller-profile-link" onClick={() => (selectedProduct.seller_id || selectedProduct.seller_telegram_id) && void openSellerProfile(selectedProduct.seller_id, selectedProduct.seller_telegram_id)}>
            <div className="product-seller-avatar">{(selectedProduct.source === 'store' ? officialStoreProfile.shop_image_url : selectedProduct.seller_shop_image_url) ? <img src={imageSrc(selectedProduct.source === 'store' ? officialStoreProfile.shop_image_url : (selectedProduct.seller_shop_image_url || ''))} alt=""/> : <Store size={20}/>}</div>
            <div><small>ВЛАДЕЛЕЦ МАГАЗИНА · ОТКРЫТЬ МАГАЗИН</small><b className="nexus-store-name">{selectedProduct.source === 'store' ? (officialStoreProfile.shop_name || 'NEXUS Store') : (selectedProduct.seller_shop_name || 'Продавец NEXUS')}</b>{selectedProduct.source === 'store' && <span className="nexus-official-badge" title="Официальный магазин платформы"><ShieldCheck size={16}/> <span>Официальный магазин NEXUS PLAYER</span></span>}{(selectedProduct.seller_review_count || 0) > 0 && <span><Star size={13} fill="currentColor"/> {selectedProduct.seller_rating} · {selectedProduct.seller_review_count} отзывов</span>}</div>
            <ChevronRight size={17}/>
          </button>
          {(selectedProduct.source === 'store' ? officialStoreProfile.description : selectedProduct.seller_description) && <p className="product-detail-seller-description">{selectedProduct.source === 'store' ? officialStoreProfile.description : selectedProduct.seller_description}</p>}
          {selectedProduct.source === 'marketplace' && selectedProduct.listing_mode === 'currency_exchange' ? <section className="nexus-currency-buy-panel">
            <div className="nexus-currency-buy-heading"><b>Пополнение аккаунта</b><span>Цена за 1 {selectedProduct.currency_code || 'RUS'}</span></div>
            <div className="admin-field"><label>Способ оплаты</label><select value={currencyPayMethod} onChange={e=>setCurrencyPayMethod(e.target.value)}><option value="card_ru">Банковская карта RU</option><option value="sbp">СБП</option><option value="usdt">USDT TRC20</option></select></div>
            {currencyPayMethod === 'usdt' ? <div className="nexus-currency-buy-grid">
              <div className="admin-field">
                <label>Получить (₽)</label>
                <input type="number" min={(selectedProduct.currency_min_order_minor ?? 0)/100} step="0.01" value={currencyBuyAmount} onChange={e=>setCurrencyBuyAmount(e.target.value)} placeholder="Сколько рублей нужно получить"/>
              </div>
              <div className="admin-field">
                <label>Заплатить (USDT TRC20)</label>
                <div className="nexus-currency-total">{(() => {
                  const rub = Number(currencyBuyAmount.replace(',','.'));
                  const usdt = usdtRubRate && Number.isFinite(rub) && rub > 0 ? rub / 0.95 / usdtRubRate : null;
                  return usdt !== null ? usdt.toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:4})+' USDT' : '—';
                })()}</div>
              </div>
              <div className="nexus-currency-rate-note" style={{gridColumn:'1 / -1'}}>
                {usdtRateLoading ? 'Загружаем актуальный курс USDT…' : usdtRateError ? usdtRateError : usdtRubRate ? `Курс: 1 USDT = ${usdtRubRate.toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})} ₽ · комиссия NEXUS 5%${usdtRateUpdatedAt ? ` · обновлён: ${new Date(usdtRateUpdatedAt).toLocaleString('ru-RU')}` : ''}` : 'Курс USDT пока недоступен.'}
              </div>
            </div> : <div className="nexus-currency-buy-grid">
              <div className="admin-field"><label>Получить ({selectedProduct.currency_code || 'RUS'})</label><input type="number" min={(selectedProduct.currency_min_order_minor ?? 0)/100} max={(selectedProduct.currency_stock_minor || 0)/100} step="0.01" value={currencyBuyAmount} onChange={e=>setCurrencyBuyAmount(e.target.value)} placeholder={`Мин. ${(selectedProduct.currency_min_order_minor || 0)/100}`}/></div>
              <div className="admin-field"><label>Заплатить (₽)</label><div className="nexus-currency-total">{(() => { const q=Number(currencyBuyAmount.replace(',','.')); const net=q*(selectedProduct.price_minor/100); return Number.isFinite(q)&&q>0 ? (net/0.95).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₽' : '—'; })()}</div></div>
            </div>}
            <div className="admin-field"><label>Логин Steam</label><input value={currencyBuyLogin} onChange={e=>setCurrencyBuyLogin(e.target.value)} placeholder="Введи логин Steam (не пароль)" autoComplete="off"/></div>
            <div className="nexus-currency-payment-summary"><span>Комиссия NEXUS</span><b>5% от суммы оплаты</b><small>Расчёт предварительный. Приём платежей картой, СБП и USDT станет доступен после подключения платёжного провайдера.</small></div>
            <button type="button" className="product-detail-buy" disabled title="Платёжный провайдер ещё не подключён">Оплата скоро станет доступна</button>
            <button type="button" className="product-detail-chat" disabled={productChatLoading} onClick={() => void startProductChat()}>
              <MessageCircle size={17}/> {productChatLoading ? 'Открываем чат…' : 'Написать продавцу'}
            </button>
          </section> : <div className="product-detail-actions">
            {!isAccountTopup(selectedProduct) && <button className={`product-detail-buy ${(cart[`${selectedProduct.source}-${selectedProduct.id}`] || 0) > 0 ? 'in-cart' : ''}`} disabled={productAvailableStock(selectedProduct) <= 0 && !(cart[`${selectedProduct.source}-${selectedProduct.id}`] || 0)} onClick={() => toggleCartProduct(selectedProduct)}><ShoppingCart size={17}/> {(cart[`${selectedProduct.source}-${selectedProduct.id}`] || 0) > 0 ? '✓ В корзине' : productAvailableStock(selectedProduct) <= 0 ? 'Нет в наличии' : 'В корзину'}</button>}
            {selectedProduct.source === 'marketplace' ? <button className="product-detail-chat" disabled={productChatLoading} onClick={() => void startProductChat()}><MessageCircle size={17}/> {productChatLoading ? 'Открываем чат…' : 'Написать продавцу'}</button> : <button className="product-detail-chat" type="button" onClick={() => setPageMessage('Обращение в NEXUS Store пока настраивается. Написать в этот чат можно будет после подключения официального канала поддержки.') }><MessageCircle size={17}/> Написать в NEXUS Store</button>}
          </div>}
          {selectedProduct.source === 'marketplace' && selectedProduct.listing_mode !== 'currency_exchange' && <button
            type="button"
            className="nexus-safe-deal-buy"
            disabled={dealCreatingProductId === selectedProduct.id || productAvailableStock(selectedProduct) <= 0}
            onClick={() => void createSafeDealFromListing(selectedProduct)}
          ><ShieldCheck size={16}/>{dealCreatingProductId === selectedProduct.id ? 'Создаём Safe Deal…' : 'Купить через гаранта NEXUS'}</button>}
          <div className="product-detail-safe-note"><ShieldCheck size={17}/><span>Перед покупкой уточни детали у продавца. Переписка сохраняется в твоём аккаунте NEXUS.</span></div>
          {selectedProduct.source === 'marketplace' && <section className="nexus-listing-chat-panel">
            <div className="nexus-listing-chat-heading"><div><small>ПЕРЕПИСКА ПО ОБЪЯВЛЕНИЮ</small><b>Чат с продавцом</b></div><span><i/> NEXUS CHAT</span></div>
            {activeConversationId && productConversations.some(conversation => conversation.id === activeConversationId && conversation.product_id === selectedProduct.id) ? <>
              <div className="nexus-listing-chat-messages">
                {productChatLoading ? <p className="muted">Загружаем переписку…</p> : productChatMessages.length === 0 ? <div className="nexus-listing-chat-empty"><MessageCircle size={22}/><b>Начни диалог</b><span>Уточни наличие, условия и сроки у продавца.</span></div> : productChatMessages.map(message => <div className={"nexus-listing-chat-message " + (message.is_mine ? "mine" : "theirs")} key={message.id}><small>{message.author_label} · {new Date(message.created_at).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})}</small><p>{message.body}</p></div>)}
              </div>
              <div className="nexus-listing-chat-quick">
                {['Актуально?','Работает в моём регионе?','Какие условия получения?'].map(question => <button type="button" key={question} onClick={() => setProductChatDraft(question)}>{question}</button>)}
              </div>
              <form className="nexus-listing-chat-compose" onSubmit={sendProductChatMessage}>
                <input aria-label="Сообщение продавцу" value={productChatDraft} onChange={event => setProductChatDraft(event.target.value)} maxLength={4000} placeholder="Написать продавцу…"/>
                <button type="submit" disabled={productChatSending || !productChatDraft.trim()} aria-label="Отправить сообщение"><Send size={16}/></button>
              </form>
            </> : <div className="nexus-listing-chat-empty">
              <MessageCircle size={22}/><b>Есть вопросы по объявлению?</b><span>Напиши продавцу прямо здесь. Переписка останется в твоём аккаунте NEXUS.</span>
              <div className="nexus-listing-chat-quick">
                {['Актуально?','Работает в моём регионе?','Какие условия получения?'].map(question => <button type="button" key={question} onClick={() => { setProductChatDraft(question); void startProductChat(); }}>{question}</button>)}
              </div>
              <button type="button" className="nexus-listing-chat-open" disabled={productChatLoading} onClick={() => void startProductChat()}><MessageCircle size={15}/>{productChatLoading ? 'Открываем чат…' : 'Открыть чат с продавцом'}</button>
            </div>}
          </section>}
          </div>
        </div>
      </div>
      {pageMessage && <p className="notice">{pageMessage}</p>}
      </section>
    </div>}

    {tab === 'support' && <section className="cartpage nexus-support-page">
      <div className="nexus-support-heading"><small>ЦЕНТР ПОМОЩИ NEXUSPLAY</small><h2>{supportTopic ? ({buyers:'Помощь покупателям',sellers:'Помощь продавцам',deals:'Безопасные сделки',account:'Аккаунт и безопасность'} as Record<string,string>)[supportTopic] : 'Чем можем помочь?'}</h2><p>Выбери нужный раздел — здесь собраны ответы и быстрые переходы к функциям NEXUSPLAY.</p></div>
      {supportTopic === null ? <div className="nexus-support-grid">
        <button type="button" className="nexus-support-card" onClick={() => setSupportTopic('buyers')}><span className="nexus-support-card-icon"><ShoppingBag size={23}/></span><span><b>Покупателям</b><small>Покупка, получение товара и вопросы по заказам</small></span><ChevronRight size={18}/></button>
        <button type="button" className="nexus-support-card" onClick={() => setSupportTopic('sellers')}><span className="nexus-support-card-icon"><Store size={23}/></span><span><b>Продавцам</b><small>Размещение товаров, работа с заказами и выплаты</small></span><ChevronRight size={18}/></button>
        <button type="button" className="nexus-support-card" onClick={() => setSupportTopic('deals')}><span className="nexus-support-card-icon"><ShieldCheck size={23}/></span><span><b>Безопасные сделки</b><small>Этапы Safe Deal, подтверждение и спор</small></span><ChevronRight size={18}/></button>
        <button type="button" className="nexus-support-card" onClick={() => setSupportTopic('account')}><span className="nexus-support-card-icon"><UserRound size={23}/></span><span><b>Аккаунт и безопасность</b><small>Профиль, уведомления и защита аккаунта</small></span><ChevronRight size={18}/></button>
        <button type="button" className="nexus-support-card" onClick={() => setTab('messages')}><span className="nexus-support-card-icon"><MessageCircle size={23}/></span><span><b>Мои переписки</b><small>Сообщения с продавцами и покупателями</small></span><ChevronRight size={18}/></button>
      </div> : <>
        <button type="button" className="nexus-support-back" onClick={() => setSupportTopic(null)}><ArrowLeft size={15}/> Все разделы</button>
        <article className="nexus-support-article">
          {supportTopic === 'buyers' && <><h3>Как купить товар</h3><ol><li>Выбери товар в маркете и внимательно прочитай описание и условия.</li><li>Создай Safe Deal. Она появится в разделе «Мои сделки».</li><li>После подтверждения оплаты продавец передаст товар. Проверь его и подтверди получение.</li></ol><p>Не передавай продавцу пароль от своего аккаунта. Для получения цифрового товара используй защищённый чат сделки.</p><button type="button" className="admin-submit" onClick={() => setTab('orders')}>Открыть мои сделки <ChevronRight size={15}/></button></>}
          {supportTopic === 'sellers' && <><h3>Работа продавца</h3><ol><li>Создай магазин и размести объявление с точным описанием, условиями и остатком.</li><li>Новые Safe Deal появятся в разделе «Мои сделки».</li><li>После подтверждения оплаты передай товар покупателю через чат сделки и отметь передачу.</li></ol><p>Не отмечай передачу до фактической отправки товара. Статус сделки обновляется для обеих сторон.</p><div className="profile-actions"><button type="button" className="admin-submit" onClick={() => setTab('seller')}>Кабинет продавца <ChevronRight size={15}/></button><button type="button" className="admin-toggle" onClick={() => setTab('orders')}>Мои сделки</button></div></>}
          {supportTopic === 'deals' && <><h3>Этапы Safe Deal</h3><div className="nexus-support-status-list"><p><b>Ожидает оплаты</b><span>Сделка создана, подтверждение платежа ещё не получено.</span></p><p><b>Оплачена</b><span>Оплата подтверждена. Продавец может передавать товар.</span></p><p><b>Передана</b><span>Продавец отметил передачу. Покупателю нужно проверить товар.</span></p><p><b>Завершена</b><span>Покупатель подтвердил получение.</span></p><p><b>Спор / Возврат</b><span>Сделка на рассмотрении или средства возвращены.</span></p></div><p>Обе стороны видят один и тот же этап в разделе «Мои сделки». Если возникла проблема, открой спор из карточки сделки.</p><button type="button" className="admin-submit" onClick={() => setTab('orders')}>Перейти к моим сделкам <ChevronRight size={15}/></button></>}
          {supportTopic === 'account' && <><h3>Безопасность аккаунта</h3><ul><li>Не передавай другим людям пароль и коды подтверждения NEXUS ID.</li><li>Проверяй уведомления о входах, сделках и изменениях статуса.</li><li>Для общения по покупке используй переписку, привязанную к товару или Safe Deal.</li></ul><div className="profile-actions"><button type="button" className="admin-submit" onClick={() => setTab('profile')}>Открыть профиль <ChevronRight size={15}/></button><button type="button" className="admin-toggle" onClick={() => setTab('notifications')}>Уведомления</button></div></>}
        </article>
      </>}
      {pageMessage && <p className="notice">{pageMessage}</p>}
    </section>}

    {tab === 'messages' && <section className="cartpage nexus-messages-page">
      <div className="messages-page-heading"><div><small>ЛИЧНЫЕ ПЕРЕПИСКИ</small><h2>Сообщения</h2><p className="muted">Задавай вопросы о товаре до оформления покупки.</p></div><button className="admin-toggle" onClick={() => void refreshProductConversations()}><RefreshCw size={14}/> Обновить</button></div>
      {!accountReady ? <div className="nexus-empty-state"><b>Нужен вход</b><p className="muted">Войди в NEXUS ID, чтобы открыть переписки с продавцами.</p><button type="button" className="admin-submit" onClick={() => { setTab('profile'); setPageMessage(''); }}>Войти</button></div> : <div className={`nexus-chat-layout ${activeConversationId ? 'has-active-chat' : ''}`}>
        <aside className="nexus-chat-inbox"><h3>Переписки ({productConversations.length})</h3>
          {productConversations.length === 0 ? <div className="nexus-chat-empty"><MessageCircle size={26}/><b>Пока нет переписок</b><span>Открой товар в каталоге и нажми «Написать продавцу».</span></div> : productConversations.map(conversation => <button type="button" className={`nexus-chat-preview ${activeConversationId === conversation.id ? 'active' : ''}`} key={conversation.id} onClick={() => void loadProductChatMessages(conversation.id)}>
            <div className="nexus-chat-preview-top"><b>{conversation.other_party_label || conversation.seller_shop_name}</b><small>{new Date(conversation.updated_at).toLocaleDateString('ru-RU')}</small></div>
            <strong>{conversation.product_title}</strong><span>{conversation.last_message_body}</span>{(conversation.unread_count || 0) > 0 && <i className="nexus-chat-unread-badge">{(conversation.unread_count || 0) > 99 ? '99+' : conversation.unread_count}</i>}
          </button>)}
        </aside>
        <section className="nexus-chat-thread">
          {!activeConversationId ? <div className="nexus-chat-thread-empty"><MessageCircle size={34}/><h3>Выбери переписку</h3><p>История сообщений по каждому товару хранится отдельно.</p></div> : <>
            <div className="nexus-chat-thread-heading"><button type="button" className="nexus-chat-mobile-back" onClick={() => setActiveConversationId(null)}><ArrowLeft size={16}/></button><div><b>{productConversations.find(c => c.id === activeConversationId)?.product_title || 'Чат с продавцом'}</b><small>{productConversations.find(c => c.id === activeConversationId)?.other_party_label || 'NEXUS Marketplace'}</small></div><div className="nexus-chat-heading-actions"><button className="admin-toggle" type="button" onClick={() => void loadProductChatMessages(activeConversationId)}><RefreshCw size={14}/> Обновить</button><button className="review-reject" type="button" onClick={() => void reportCurrentProductChat()}>Пожаловаться</button></div></div>
            <div className="nexus-chat-messages">{productChatLoading ? <p className="muted">Загружаем сообщения…</p> : productChatMessages.length === 0 ? <div className="nexus-chat-empty"><MessageCircle size={24}/><b>Начни диалог</b><span>Спроси продавца о наличии, сроках или деталях товара.</span></div> : productChatMessages.map(message => <div className={`nexus-chat-message-row ${message.is_mine ? 'mine' : 'theirs'}`} key={message.id}><button type="button" className="nexus-chat-message-avatar nexus-chat-profile-link" onClick={() => void openPublicMemberProfile(message.author_telegram_id)} aria-label={`Открыть профиль ${message.author_label}`}>{message.author_avatar_url ? <img src={imageSrc(message.author_avatar_url)} alt=""/> : <UserRound size={14}/>}</button><div className={`nexus-chat-bubble ${message.is_mine ? 'mine' : 'theirs'}`}><small><button type="button" className="nexus-chat-author-link" onClick={() => void openPublicMemberProfile(message.author_telegram_id)}>{message.author_label}</button> · {new Date(message.created_at).toLocaleString('ru-RU')}</small><p>{message.body}</p></div></div>)}</div>
            <form className="nexus-chat-compose" onSubmit={sendProductChatMessage}><textarea value={productChatDraft} onChange={e => setProductChatDraft(e.target.value)} maxLength={4000} rows={2} placeholder="Напиши сообщение продавцу…"/><button className="product-detail-buy" disabled={productChatSending || !productChatDraft.trim()}><Send size={16}/>{productChatSending ? 'Отправляем…' : 'Отправить'}</button></form>
          </>}
        </section>
      </div>}
      {pageMessage && <p className="notice">{pageMessage}</p>}
    </section>}

    {tab === 'public-profile' && <section className="nexus-public-profile-page">
      <div className="nexus-public-profile-toolbar">
        <button type="button" className="nexus-public-profile-back" onClick={closePublicMemberProfile}><ArrowLeft size={16}/> Назад к переписке</button>
        <span>ПУБЛИЧНЫЙ ПРОФИЛЬ NEXUS · @{publicMemberRouteId}</span>
      </div>
      {publicMemberLoading && <div className="nexus-public-profile-state"><RefreshCw size={22} className="nexus-profile-spin"/><b>Загружаем профиль…</b><p>Получаем публичную информацию участника.</p></div>}
      {!publicMemberLoading && publicMemberError && <div className="nexus-public-profile-state is-error"><UserRound size={24}/><b>Не удалось открыть профиль</b><p>{publicMemberError}</p><button type="button" className="nexus-public-profile-back" onClick={closePublicMemberProfile}>Вернуться назад</button></div>}
      {!publicMemberLoading && !publicMemberError && selectedPublicMember && <article className="nexus-public-profile-card">
        <header className="nexus-public-profile-hero">
          <div className="nexus-public-profile-avatar">{selectedPublicMember.avatar_url ? <img src={imageSrc(selectedPublicMember.avatar_url)} alt=""/> : <UserRound size={42}/>}</div>
          <div className="nexus-public-profile-identity"><small>УЧАСТНИК NEXUSPLAY</small><h1>{selectedPublicMember.display_name || selectedPublicMember.nickname || 'Пользователь NEXUS'}</h1>{selectedPublicMember.role_label && <span className={`nexus-member-role nexus-member-role-${selectedPublicMember.role_label === 'АДМИН' ? 'admin' : 'moderator'}`}>{selectedPublicMember.role_label}</span>}{selectedPublicMember.nickname && <span>@{selectedPublicMember.nickname.replace(/^@/, '')}</span>}{selectedPublicMember.bio && <p className="nexus-public-profile-bio">{selectedPublicMember.bio}</p>}{selectedPublicMember.joined_at && <p>На NEXUS с {new Date(selectedPublicMember.joined_at).toLocaleDateString('ru-RU')}</p>}</div>
          <div className="nexus-public-profile-xp"><b style={{color:selectedPublicMember.level_color}}>◆ Уровень {selectedPublicMember.level}</b><strong>{selectedPublicMember.xp.toLocaleString('ru-RU')} XP</strong>{currentUser && String(currentUser.telegram_id) === selectedPublicMember.account_id && <button type="button" className="admin-toggle" onClick={openOwnProfileEditor}>Редактировать профиль</button>}</div>
        </header>
        <section className="nexus-public-profile-stats" aria-label="Статистика участника">
          <div><span>Покупки</span><b>{selectedPublicMember.completed_purchases.toLocaleString('ru-RU')}</b></div>
          <div><span>Продажи</span><b>{selectedPublicMember.completed_sales.toLocaleString('ru-RU')}</b></div>
          <div><span>Отзывы</span><b>{selectedPublicMember.reviews_written.toLocaleString('ru-RU')}</b></div>
        </section>
        {selectedPublicMember.rewards && selectedPublicMember.rewards.length > 0 && <section className="nexus-public-profile-rewards"><h3>Награды</h3><p>Полученные достижения пользователя: {selectedPublicMember.rewards.length}</p></section>}
        {selectedPublicMember.seller && <section className="nexus-public-profile-shop">
          <div className="nexus-public-profile-shop-avatar">{selectedPublicMember.seller.shop_image_url ? <img src={imageSrc(selectedPublicMember.seller.shop_image_url)} alt=""/> : <Store size={22}/>}</div>
          <div className="nexus-public-profile-shop-info"><small>МАГАЗИН ПРОДАВЦА</small><b>{selectedPublicMember.seller.shop_name}</b><span>{selectedPublicMember.seller.rating !== null ? `★ ${selectedPublicMember.seller.rating.toFixed(2)} · ${selectedPublicMember.seller.review_count} отзывов` : 'Пока нет отзывов'}{selectedPublicMember.seller.verified_shop ? ' · Подтверждённый магазин' : ''}</span></div>
          <button type="button" className="nexus-public-profile-shop-button" onClick={() => { const sellerId=selectedPublicMember.seller?.id; const sellerName=selectedPublicMember.display_name; if (sellerId) { setPublicMemberRouteId(''); setSelectedPublicMember(null); const url = new URL(window.location.href); url.searchParams.delete('member'); window.history.pushState({}, '', `${url.pathname}${url.search}${url.hash}`); void openSellerProfile(sellerId); } else setPageMessage(`Магазин ${sellerName} временно недоступен.`); }}>Открыть магазин <ChevronRight size={16}/></button>
        </section>}
      </article>}
    </section>}

    {tab === 'cart' && <section className="cartpage"><small>ТВОЙ ВЫБОР</small><h2>Корзина</h2>
      {count === 0 ? <div className="nexus-empty-state"><b>Корзина пуста</b><p className="muted">Добавь товары из каталога — они появятся здесь.</p><button type="button" className="admin-submit" onClick={() => setTab('shop')}>Перейти в каталог</button></div> : <>
        <div className="nexus-cart-lines">{cartItems.map(p => <article className="cartline nexus-cart-line" key={`${p.source}-${p.id}`}>
          <div className="nexus-cart-product-art">{p.image_url ? <img src={imageSrc(p.image_url)} alt=""/> : <Gift size={24}/>}</div>
          <div className="nexus-cart-product-copy"><span className={`nexus-cart-source ${p.source === 'store' ? 'official' : ''}`}>{p.source === 'store' ? 'NEXUS OFFICIAL' : (p.seller_shop_name || 'МАГАЗИН ПРОДАВЦА')}</span><b>{p.title}</b><small>{money(p.price_minor, p.currency)} за шт. · Остаток: {productAvailableStock(p)} шт.</small></div>
          <div className="nexus-cart-line-end"><div className="qty"><button type="button" aria-label="Уменьшить количество" onClick={() => remove(p)}><Minus size={14} /></button><b>{cart[`${p.source}-${p.id}`]}</b><button type="button" aria-label="Увеличить количество" disabled={(cart[`${p.source}-${p.id}`] || 0) >= productAvailableStock(p)} onClick={() => add(p)}><Plus size={14} /></button></div><strong>{money((cart[`${p.source}-${p.id}`] || 0) * p.price_minor, p.currency)}</strong><button type="button" className="nexus-cart-remove" onClick={() => toggleCartProduct(p)} aria-label={`Удалить ${p.title} из корзины`}><X size={15}/></button></div>
        </article>)}</div>
        <div className="total nexus-cart-total"><span><small>СУММА ЗАКАЗА</small>Итого</span><b>{Object.entries(totalsByCurrency).map(([currency, amount]) => money(amount, currency)).join(' + ')}</b></div>
        <div className="nexus-cart-promo"><label htmlFor="nexus-cart-promo-code"><Ticket size={15}/> Промокод</label><div><input id="nexus-cart-promo-code" value={promoCodeInput} onChange={e=>{setPromoCodeInput(e.target.value.toUpperCase());setPromoQuote(null);}} placeholder="Введи промокод NEXUSPLAY"/><button type="button" className="admin-toggle" disabled={promoQuoteBusy || !promoCodeInput.trim()} onClick={()=>void quoteCartPromo()}>{promoQuoteBusy ? 'Проверяем…' : 'Проверить'}</button></div>{promoQuote && <p><b>{promoQuote.code}</b> · скидка {promoQuote.discount_percent}%: {money(promoQuote.discount_minor,promoQuote.currency)}. После скидки: <strong>{money(promoQuote.total_minor,promoQuote.currency)}</strong><small>{promoQuote.message}</small></p>}</div>
        <button className="primary" onClick={checkout}>Перейти к оформлению <ArrowRight size={17} /></button>{notice && <p className="notice">{notice}</p>}
      </>}
    </section>}

    {tab === 'checkout' && <section className="cartpage nexus-checkout-page"><button type="button" className="product-back-button" onClick={() => setTab('cart')}><ArrowLeft size={16}/> Вернуться в корзину</button><small>ПОСЛЕДНИЙ ШАГ ПЕРЕД ПОКУПКОЙ</small><h2>Оформление заказа</h2><div className="nexus-checkout-card"><div className="nexus-checkout-heading"><div><b>Состав заказа</b><small>{count} {count === 1 ? 'товар' : count < 5 ? 'товара' : 'товаров'}</small></div><ShieldCheck size={22}/></div>{cartItems.map(p=><div className="nexus-checkout-row" key={`${p.source}-${p.id}`}><span>{p.title} × {cart[`${p.source}-${p.id}`]}</span><b>{money(p.price_minor * (cart[`${p.source}-${p.id}`] || 0),p.currency)}</b></div>)}<div className="nexus-checkout-total"><span>К оплате</span><b>{Object.entries(totalsByCurrency).map(([currency,amount])=>money(amount,currency)).join(' + ')}</b></div></div><div className="nexus-checkout-unavailable"><ShieldCheck size={20}/><div><b>Безопасная оплата пока не подключена</b><p>Мы готовим интеграцию с ЮKassa. Заказ не будет создан, деньги не списываются, а цифровые товары не выдаются до подтверждения платежа сервером.</p></div></div><button type="button" className="primary" onClick={() => setTab('cart')}><ArrowLeft size={16}/> Вернуться и изменить корзину</button>{pageMessage && <p className="notice">{pageMessage}</p>}</section>}

    {tab === 'orders' && <section className="cartpage"><small>ИСТОРИЯ SAFE DEAL</small><div className="status-line"><h2>Мои сделки</h2><button className="admin-toggle" onClick={() => void refreshDeals()}><RefreshCw size={14}/> Обновить</button></div>
      {!accountReady ? <div className="nexus-empty-state"><b>Нужен вход</b><p className="muted">Войди в NEXUS ID, чтобы увидеть свои сделки.</p><button type="button" className="admin-submit" onClick={() => { setTab('profile'); setPageMessage(''); }}>Войти</button></div> : myDeals.length === 0 ? <div className="nexus-empty-state"><b>Сделок пока нет</b><p className="muted">История появится здесь после первой покупки через Safe Deal.</p><button type="button" className="admin-submit" onClick={() => setTab('shop')}>Перейти в каталог</button></div> : <div className="nexus-deals-workspace">
        <aside className="nexus-deal-list" aria-label="Список сделок">
          <div className="nexus-deal-list-heading"><b>Мои сделки и ключи</b><span>{myDeals.length}</span></div>
          {myDeals.map(deal => <button type="button" key={deal.id} className={"nexus-deal-list-item" + ((selectedDealId ?? myDeals[0]?.id) === deal.id ? " is-active" : "")} onClick={() => { setSelectedDealId(deal.id); setActiveConversationId(null); setProductChatMessages([]); setRevealedDeliveryMessageIds([]); }}>
            <span className="nexus-deal-list-art">{marketplaceProducts.find(product => product.id === deal.product_id)?.image_url ? <img src={imageSrc(marketplaceProducts.find(product => product.id === deal.product_id)?.image_url)} alt=""/> : (deal.product_title?.trim().slice(0,1).toUpperCase() || <ShoppingBag size={17}/>)}</span>
            <span className="nexus-deal-list-copy"><b>{deal.product_title || ("Сделка #" + deal.id)}</b><small>#{deal.id} · {new Date(deal.created_at).toLocaleDateString('ru-RU')}</small><em className={"status-pill status-" + deal.status}>{({awaiting_payment:'Ожидает оплаты',paid:'Оплачена',delivered:'Передана',completed:'Завершена',disputed:'Спор',refunded:'Возвращена'} as Record<string,string>)[deal.status] || deal.status}</em></span>
            <strong>{money(deal.amount_minor, deal.currency)}</strong>
          </button>)}
        </aside>
        <div className="nexus-deal-detail-panel">{myDeals.filter(deal => deal.id === (selectedDealId ?? myDeals[0]?.id)).map(deal => <article className="admin-card nexus-deal-card" key={deal.id}>
        <div className="status-line"><div><small>СДЕЛКА #{deal.id}</small><h3>{money(deal.amount_minor, deal.currency)}</h3></div><span className={`status-pill status-${deal.status}`}>{({awaiting_payment:'Ожидает оплаты',paid:'Оплачена',delivered:'Передана',completed:'Завершена',disputed:'Спор',refunded:'Возвращена'} as Record<string,string>)[deal.status] || deal.status}</span></div>
        <p className="muted">{deal.buyer_telegram_id === currentUser?.telegram_id ? 'Ты покупатель' : 'Ты продавец'} · {deal.product_title ? `Товар: ${deal.product_title} · ` : ''}{new Date(deal.created_at).toLocaleString('ru-RU')}</p>
        <div className="nexus-deal-dates">{deal.paid_at && <span>Оплата: {new Date(deal.paid_at).toLocaleString('ru-RU')}</span>}{deal.delivered_at && <span>Передача: {new Date(deal.delivered_at).toLocaleString('ru-RU')}</span>}{deal.completed_at && <span>Завершена: {new Date(deal.completed_at).toLocaleString('ru-RU')}</span>}</div>
        <section className="nexus-deal-chat-panel">
          <div className="nexus-deal-chat-heading">
            <div><small>SAFE DEAL · NEXUS CHAT</small><b>Защищённый чат сделки</b></div>
            <button type="button" className="admin-toggle" disabled={productChatLoading} onClick={() => void openDealChat(deal)}><MessageCircle size={14}/>{productChatLoading ? 'Загружаем…' : activeConversationId && productConversations.some(item => item.id === activeConversationId && item.product_id === deal.product_id && item.buyer_telegram_id === deal.buyer_telegram_id) ? 'Обновить чат' : 'Открыть чат'}</button>
          </div>
          {activeConversationId && productConversations.some(item => item.id === activeConversationId && item.product_id === deal.product_id && item.buyer_telegram_id === deal.buyer_telegram_id && item.seller_telegram_id === deal.seller_telegram_id) ? <>
            {productChatMessages.filter(message => message.body.startsWith('🤖 NEXUS AUTO DELIVERY')).map(message => <div className="nexus-deal-delivery-data" key={message.id}>
              <div><b><ShieldCheck size={14}/> Данные автоматической выдачи</b><span className="nexus-deal-delivery-actions">
                <button type="button" className="admin-toggle" onClick={() => setRevealedDeliveryMessageIds(ids => ids.includes(message.id) ? ids.filter(id => id !== message.id) : [...ids, message.id])}>{revealedDeliveryMessageIds.includes(message.id) ? 'Скрыть' : 'Показать'}</button>
                {revealedDeliveryMessageIds.includes(message.id) && <button type="button" className="admin-toggle" onClick={() => void copyDealDeliveryPayload(message)}>Скопировать</button>}
              </span></div>
              <pre>{revealedDeliveryMessageIds.includes(message.id) ? message.body.split('\n').slice(1).join('\n').trim() : '••••••••••••••••••••••••••••••••'}</pre>
            </div>)}
            <div className="nexus-deal-chat-messages">
              {productChatLoading ? <p className="muted">Загружаем сообщения…</p> : productChatMessages.filter(message => !message.body.startsWith('🤖 NEXUS AUTO DELIVERY')).length === 0 ? <p className="muted">Обычных сообщений пока нет.</p> : productChatMessages.filter(message => !message.body.startsWith('🤖 NEXUS AUTO DELIVERY')).map(message => <div className={"nexus-deal-chat-message " + (String(message.author_telegram_id) === String(currentUser?.telegram_id) ? 'mine' : 'theirs')} key={message.id}><small>{message.author_label} · {new Date(message.created_at).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})}</small><p>{message.body}</p></div>)}
            </div>
            <form className="nexus-deal-chat-compose" onSubmit={sendProductChatMessage}>
              <input value={productChatDraft} onChange={event => setProductChatDraft(event.target.value)} maxLength={4000} placeholder="Сообщение по сделке…"/>
              <button type="submit" disabled={productChatSending || !productChatDraft.trim()} aria-label="Отправить сообщение"><Send size={15}/></button>
            </form>
          </> : <div className="nexus-deal-chat-empty"><MessageCircle size={22}/><b>Все детали сделки — в одном защищённом чате</b><span>Открой переписку, чтобы увидеть сообщения продавца и данные автовыдачи, если они были отправлены.</span></div>}
        </section>

        <div className="nexus-deal-progress" aria-label="Этапы безопасной сделки">
          {[
            {label:'Оплата принята',done:['paid','delivered','completed'].includes(deal.status)},
            {label:'Передача товара',done:['delivered','completed'].includes(deal.status)},
            {label:'Проверка покупателем',done:deal.status === 'completed'},
            {label:'Сделка завершена',done:deal.status === 'completed'},
          ].map((step,index) => <div key={step.label} className={"nexus-deal-progress-step " + (step.done ? "is-done" : "") + (!step.done && index === (deal.status === 'awaiting_payment' ? 0 : deal.status === 'paid' ? 1 : deal.status === 'delivered' ? 2 : -1) ? " is-current" : "")}>
            <span>{step.done ? <CheckCircle2 size={14}/> : index + 1}</span><b>{step.label}</b>
          </div>)}
        </div>
        {deal.seller_telegram_id === currentUser?.telegram_id && deal.status === 'completed' && deal.payout_state === 'held_24h' && deal.payout_available_at && <div className="nexus-payout-status held"><ShieldCheck size={17}/><span><b>Автоматическая задержка вывода — 24 часа</b><small>Для всех продавцов. Средства станут доступны к выплате {new Date(deal.payout_available_at).toLocaleString('ru-RU')}.</small></span></div>}
        {deal.seller_telegram_id === currentUser?.telegram_id && deal.status === 'completed' && deal.payout_state === 'available_for_payout' && <div className="nexus-payout-status ready"><BadgeCheck size={17}/><span><b>24-часовой период удержания завершён</b><small>Сумма допущена к выплате. Фактическое перечисление станет доступно после подключения платёжного провайдера.</small></span></div>}
        {deal.seller_telegram_id === currentUser?.telegram_id && deal.payout_state === 'frozen_account' && <div className="nexus-payout-status frozen"><XCircle size={17}/><span><b>Вывод временно ограничен</b><small>На аккаунте действует дополнительное финансовое ограничение администрации.</small></span></div>}
        {deal.dispute_reason && <p className="notice">Причина спора: {deal.dispute_reason}</p>}
        <div className="profile-actions">
          {deal.seller_telegram_id === currentUser?.telegram_id && deal.status === 'paid' && <button className="admin-submit" onClick={() => void dealAction(deal.id,'deliver')}>Отметить передачу</button>}
          {deal.buyer_telegram_id === currentUser?.telegram_id && deal.status === 'delivered' && <button className="admin-submit" onClick={() => void dealAction(deal.id,'confirm')}>Подтвердить получение</button>}
          {(deal.status === 'paid' || deal.status === 'delivered' || deal.status === 'completed') && <button className="review-reject" onClick={() => setDisputeDrafts(d => ({...d,[deal.id]:d[deal.id] || ''}))}>Вызвать арбитра NEXUS</button>}
        </div>
        {disputeDrafts[deal.id] !== undefined && (deal.status === 'paid' || deal.status === 'delivered' || deal.status === 'completed') && <div className="admin-field"><label>Причина обращения к арбитру</label><textarea value={disputeDrafts[deal.id]} onChange={e=>setDisputeDrafts(d=>({...d,[deal.id]:e.target.value}))} maxLength={3000} placeholder="Опиши проблему..."/><button className="review-reject" onClick={() => void dealAction(deal.id,'dispute')}>Отправить спор</button></div>}
        {deal.buyer_telegram_id === currentUser?.telegram_id && deal.status === 'completed' && (deal.reviewed ? <p className="notice">Отзыв по этому товару уже опубликован. Спасибо!</p> : <div className="admin-field deal-review-editor"><label>Оценка магазина за покупку «{deal.product_title || `#${deal.product_id}`}»</label><div className="deal-review-stars" role="group" aria-label="Оценка от 1 до 5 звёзд">{[1,2,3,4,5].map(star => <button type="button" key={star} className={star <= (reviewDrafts[deal.id]?.rating ?? 5) ? 'active' : ''} onClick={() => setReviewDrafts(d=>({...d,[deal.id]:{rating:star,comment:d[deal.id]?.comment || ''}}))} aria-label={`${star} из 5`}><Star size={24} fill="currentColor"/></button>)}</div><textarea value={reviewDrafts[deal.id]?.comment || ''} onChange={e=>setReviewDrafts(d=>({...d,[deal.id]:{rating:d[deal.id]?.rating || 5,comment:e.target.value}}))} maxLength={1200} placeholder="Комментарий необязателен — можно отправить только оценку."/><button className="admin-submit" onClick={() => void submitDealReview(deal.id)}>Опубликовать отзыв</button></div>)}
      </article>)}</div>
      </div>}
      {pageMessage && <p className="notice">{pageMessage}</p>}
    </section>}
    {tab === 'favorites' && <section className="cartpage"><small>ТВОИ СОХРАНЁННЫЕ ТОВАРЫ</small><h2>Избранное</h2>{favorites.length === 0 ? <div className="nexus-empty-state"><b>В избранном пока пусто</b><p className="muted">Нажми на сердечко в карточке товара — и он появится здесь, чтобы не потерять.</p><button type="button" className="admin-submit" onClick={() => setTab('shop')}>Перейти в каталог</button></div> : <div className="market-products-grid">{favorites.map(p=><article className="market-product-card nexus-clickable-product" role="link" tabIndex={0} key={`${p.source}-${p.id}`} onClick={()=>openProductDetail(p)}><div className="market-product-art">{p.image_url ? <img src={imageSrc(p.image_url)} alt={p.title}/> : <div className="market-art-fallback"><Gift size={38}/></div>}<span className="market-product-category">ИЗБРАННОЕ</span></div><div className="market-product-info"><div className="market-product-seller"><span className="seller-dot"/><span className="nexus-store-name">{p.source === 'store' ? (officialStoreProfile.shop_name || 'NEXUS Store') : (p.seller_shop_name || 'Продавец NEXUS')}</span></div><h3>{p.title}</h3><p>{p.description || 'Описание предложения пока не добавлено.'}</p><small className={`market-stock-label ${productAvailableStock(p) <= 0 ? 'out' : ''}`}>{productAvailableStock(p) > 0 ? `В наличии: ${productAvailableStock(p)} шт.` : 'Нет в наличии'}</small><div className="market-product-footer"><div><small>ЦЕНА</small><b>{money(p.price_minor,p.currency)}</b></div>{!isAccountTopup(p) && <button type="button" disabled={productAvailableStock(p) <= 0 && !(cart[`${p.source}-${p.id}`] || 0)} className={(cart[`${p.source}-${p.id}`] || 0) > 0 ? 'in-cart' : ''} onClick={e=>{e.stopPropagation();toggleCartProduct(p);}}>{(cart[`${p.source}-${p.id}`] || 0) > 0 ? '✓ В корзине' : productAvailableStock(p) <= 0 ? 'Нет в наличии' : 'В корзину'}</button>}</div><div className="market-favorite-actions"><button type="button" onClick={e=>{e.stopPropagation();void toggleFavorite(p);}}>Убрать из избранного</button><button type="button" onClick={e=>{e.stopPropagation();openProductDetail(p);}}>Подробнее <ChevronRight size={14}/></button></div></div></article>)}</div>}</section>}
    {tab === 'notifications' && <section className="cartpage"><div className="status-line"><div><small>NEXUS UPDATES</small><h2>Уведомления</h2></div>{notifications.some(n=>!n.read_at) && <button type="button" className="admin-toggle" onClick={()=>void markAllNotificationsRead()}>Прочитать всё</button>}</div>{notifications.length === 0 ? <div className="nexus-empty-state"><b>Уведомлений нет</b><p className="muted">Здесь появятся ответы продавцов, статусы сделок и новости NEXUS.</p><button type="button" className="admin-submit" onClick={() => setTab('shop')}>Перейти в каталог</button></div> : <div className="admin-products">{notifications.map(n=><article className={`admin-card nexus-notification ${n.read_at ? '' : 'unread'}`} key={n.id}><div className="status-line"><b>{n.title}</b><small>{new Date(n.created_at).toLocaleString('ru-RU')}</small></div><p>{notificationBodyText(n.body)}</p>{!n.read_at && <button className="admin-toggle" onClick={() => void markNotificationRead(n.id)}>Отметить прочитанным</button>}</article>)}</div>}</section>}
    {tab === 'profile' && <section className="cartpage profile-page"><small>АККАУНТ</small><div className="profile-page-heading"><h2>Профиль</h2>{currentUser && <button type="button" className="admin-toggle" onClick={()=>{const editor=document.getElementById('nexus-profile-bio');editor?.scrollIntoView({behavior:'smooth',block:'center'});editor?.focus();}}>Редактировать профиль</button>}</div>{currentUser ? <>
        <div className="profile-summary">
          <div className="profile-avatar">{currentUser.avatar_url ? <img src={imageSrc(currentUser.avatar_url)} alt="Фото профиля"/> : (currentUser.public_nickname || currentUser.first_name || 'N').trim().charAt(0).toUpperCase()}</div>
          <div><b>{currentUser.public_nickname || 'Публичный ник не задан'}</b><span>NEXUS ID · @{currentUser.username || 'не указан'}</span><small className="muted">ID аккаунта: {currentUser.account_id}</small><div className="profile-avatar-actions"><label className="admin-toggle seller-file-button">{avatarSaving ? 'Загрузка…' : currentUser.avatar_url ? 'Заменить фото профиля' : 'Загрузить фото профиля'}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={avatarSaving} onChange={e => { void uploadAvatar(e.target.files?.[0]); e.currentTarget.value=''; }}/></label>{currentUser.avatar_url && <button type="button" className="review-reject" disabled={avatarSaving} onClick={() => void removeAvatar()}>Удалить</button>}</div></div>
        </div>
        <div className="admin-card nexus-profile-editor-card">
          <div className="auth-methods-heading"><div><span className="auth-section-kicker">ПУБЛИЧНЫЙ ПРОФИЛЬ</span><h3>Информация о себе</h3></div></div>
          
          <div className="admin-field"><label htmlFor="nexus-profile-bio">О себе</label><textarea id="nexus-profile-bio" rows={4} maxLength={500} value={profileBioDraft} onChange={e=>setProfileBioDraft(e.target.value)} placeholder="Расскажи немного о себе…"/><small className="muted">До 500 символов. Текст будет виден в публичном профиле.</small></div>
          <div className="profile-actions"><button type="button" className="admin-submit" onClick={()=>void savePublicProfile()} disabled={profileSaving || profileBioDraft === (currentUser.bio || '')}>{profileSaving ? 'Сохраняем…' : 'Сохранить профиль'}</button></div>
        </div>
        <div className="admin-card nexus-level-card">
          <div className="auth-methods-heading"><div><span className="auth-section-kicker">NEXUS LEVELS</span><h3><Trophy size={17}/> Уровень участника</h3></div><span className={`nexus-level-number ${experienceData?.level === 100 ? 'level-100' : ''}`} style={{'--level-color':experienceData?.level_color || '#AEB8C4'} as React.CSSProperties}>◆ Уровень {experienceData?.level ?? 0}</span></div>
          {experienceData ? <>
            <div className="nexus-level-progress-layout">
              <div className="nexus-level-progress-main">
                <div className="nexus-level-progress-head">
                  <div><small>ТВОЙ ОПЫТ</small><b>{experienceData.xp.toLocaleString('ru-RU')} <span>XP</span></b></div>
                  <div className="nexus-level-next-copy"><small>{experienceData.next_level_xp === null ? 'СТАТУС' : 'СЛЕДУЮЩАЯ ЦЕЛЬ'}</small><b>{experienceData.next_level_xp === null ? 'Королевский бриллиант' : `Уровень ${experienceData.level + 1}`}</b></div>
                </div>
                <div className="nexus-level-progress" role="progressbar" aria-label="Прогресс до следующего уровня" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100,Math.max(0,experienceData.progress_percent))}>
                  <span style={{width:`${Math.min(100,Math.max(0,experienceData.progress_percent))}%`}} />
                </div>
                <div className="nexus-level-progress-foot">
                  <span>{experienceData.next_level_xp === null ? 'Все уровни пройдены' : `${Math.max(0,experienceData.xp-experienceData.level_floor).toLocaleString('ru-RU')} / ${Math.max(1,experienceData.next_level_xp-experienceData.level_floor).toLocaleString('ru-RU')} XP`}</span>
                  <b>{Math.min(100,Math.max(0,experienceData.progress_percent))}%</b>
                </div>
                <div className="nexus-level-stats"><span>Покупок: <b>{experienceData.completed_purchases}</b></span><span>Продаж: <b>{experienceData.completed_sales}</b></span><span>Отзывов: <b>{experienceData.reviews_written}</b></span></div>
              </div>
              <div className="nexus-level-target">
                <span>{experienceData.next_level_xp === null ? 'NEXUS DIAMOND' : 'ОСТАЛОСЬ ДО ЦЕЛИ'}</span>
                <strong>{experienceData.next_level_xp === null ? 'MAX' : Math.max(0,experienceData.next_level_xp-experienceData.xp).toLocaleString('ru-RU')}</strong>
                <small>{experienceData.next_level_xp === null ? 'Ты достиг особого уровня 100' : 'XP до следующего уровня'}</small>
              </div>
            </div>
            <div className="nexus-level-roadmap" aria-label="Следующие уровни">
              {Array.from({length:Math.min(4,Math.max(0,100-experienceData.level))},(_,index)=>experienceData.level+index+1).map((milestoneLevel,index) => {
                const threshold = levelThreshold(milestoneLevel);
                return <div key={milestoneLevel} className={`nexus-level-step ${index === 0 ? 'next' : ''}`}>
                  <span>УРОВЕНЬ {milestoneLevel}</span><b>{threshold.toLocaleString('ru-RU')} XP</b><small>{index === 0 ? 'Ближайшая цель' : 'Следующий этап'}</small>
                </div>;
              })}
              {experienceData.level === 100 && <div className="nexus-level-step achieved level-100"><span>УНИКАЛЬНЫЙ СТАТУС</span><b>💎 Королевский бриллиант</b><small>Максимальный уровень открыт</small></div>}
            </div>
            <div className="nexus-achievements">{experienceData.achievements.length ? experienceData.achievements.map(item=><span key={item.id} title={item.description}><Trophy size={13}/>{item.title}</span>) : <small className="muted">Достижения появятся после первых завершённых сделок.</small>}</div>
            {/* Коллекция медалей и закрепление наград отложены до утверждения правил выдачи. */}
          </> : <div className="nexus-level-empty"><Trophy size={19}/><span><b>Твой путь к следующему уровню начинается здесь</b><small>XP начисляется за завершённые Safe Deal: 40 XP покупателю и 60 XP продавцу. Данные уровня загружаются из профиля.</small></span></div>}
          <small className="muted">XP начисляется после завершения Safe Deal и автоматически отменяется при возврате сделки.</small>
        </div>
        <div className="admin-card nexus-following-card"><div className="auth-methods-heading"><div><span className="auth-section-kicker">MY FOLLOWING</span><h3><Users size={17}/> Магазины, на которые ты подписан</h3></div><button className="admin-toggle" onClick={()=>void refreshFollowing()}><RefreshCw size={14}/> Обновить</button></div>
          {followingShops.length ? <div className="nexus-following-list">{followingShops.map(shop=><button type="button" key={shop.seller_id} onClick={()=>void openSellerProfile(shop.seller_id)}><span className="nexus-following-avatar">{shop.shop_image_url ? <img src={imageSrc(shop.shop_image_url)} alt=""/> : <Store size={17}/>}</span><span><b>{shop.shop_name}</b><small>{shop.follower_count} подписчиков</small></span><ChevronRight size={16}/></button>)}</div> : <p className="muted">Ты пока не подписан ни на один магазин. Подписывайся на интересных продавцов, чтобы получать новости о новых товарах и скидках.</p>}
        </div>
        <div className="admin-card nexus-appearance-card">
          <div className="auth-methods-heading"><div><span className="auth-section-kicker">ПЕРСОНАЛИЗАЦИЯ</span><h3>Оформление NEXUS</h3></div></div>
          <p className="muted">Выбери светлую или тёмную тему. В NEXUS используется единая нейтральная палитра с деликатным бирюзовым фирменным акцентом.</p>
          <div className="nexus-setting-group"><b>Тема интерфейса</b><div className="nexus-choice-row">
            <button type="button" className={`nexus-choice ${visualTheme === 'system' ? 'active' : ''}`} onClick={() => setVisualTheme('system')}>Как на устройстве</button>
            <button type="button" className={`nexus-choice ${visualTheme === 'dark' ? 'active' : ''}`} onClick={() => setVisualTheme('dark')}>Тёмная</button>
            <button type="button" className={`nexus-choice ${visualTheme === 'light' ? 'active' : ''}`} onClick={() => setVisualTheme('light')}>Светлая</button>
          </div></div>
          <div className="nexus-setting-group"><b>Фирменный акцент</b><p className="muted">Приглушённая бирюза применяется только к активным элементам и основным действиям. Основная цветовая гамма остаётся нейтральной.</p></div>
        </div>
        <div className="admin-card auth-methods-card">
          <div className="auth-methods-heading"><div><span className="auth-section-kicker">БЕЗОПАСНОСТЬ</span><h3>Способы входа</h3></div><span className="auth-protection">СПОСОБЫ ВХОДА</span></div>
          <p className="muted">Подключай дополнительные способы входа, чтобы безопасно возвращаться в свой аккаунт. Аккаунты не объединяются по совпадению email.</p>
          <div className="identity-list">
            {isGoogleConnected ? <div className="identity-row">
              <div className="provider-mark google-mark">G</div><div className="identity-details"><b>Google</b><small>{authIdentities.find(item => item.provider === 'google')?.email || 'Google аккаунт подтверждён'}</small></div><span className="identity-connected"><CheckCircle2 size={14}/> Подключён</span>
            </div> : <div className="identity-row identity-row-action">
              <div className="provider-mark google-mark">G</div><div className="identity-details"><b>Google</b><small>Не подключён</small></div><div className="identity-action-stack"><button className="auth-provider-button google-provider-button compact-provider-button" disabled={authBusy || !googleReady} onClick={startGooglePrompt}><span className="google-letter">G</span><span>Подключить</span></button>{googleFallback && <div className="google-auth-frame google-fallback-frame"><div ref={googleButtonRef} /></div>}</div>
            </div>}
            {isTelegramConnected ? <div className="identity-row">
              <div className="provider-mark telegram-mark">✈</div><div className="identity-details"><b>Telegram</b><small>Telegram аккаунт подтверждён</small></div><span className="identity-connected"><CheckCircle2 size={14}/> Подключён</span>
            </div> : <div className="identity-row identity-row-action">
              <div className="provider-mark telegram-mark">✈</div><div className="identity-details"><b>Telegram</b><small>Не подключён</small></div>{authConfig.telegram_login_enabled ? <button className="auth-link-button telegram-link-button" disabled={authBusy} onClick={async () => { try { setAuthBusy(true); const result=await apiRequest('/api/auth/telegram/start?link=true',initData,{}); window.location.href=result.authorization_url; } catch(error) { setPageMessage(error instanceof Error?error.message:'Не удалось начать привязку Telegram.'); setAuthBusy(false); } }}>Привязать Telegram</button> : <span className="identity-pending">Скоро</span>}
            </div>}
          </div>
          <div className="identity-row identity-row-action email-2fa-row">
            <div className="identity-details"><b>Двухфакторная защита по email</b><small>{email2faEnabled ? 'При входе по паролю запрашивается код из письма' : 'Дополнительный код при входе выключен'}</small></div>
            <span className="identity-connected">{email2faEnabled ? 'Включена' : 'Выключена'}</span>
          </div>
          <div className="admin-field"><label>Текущий пароль NEXUS ID для изменения 2FA</label><input type="password" value={twoFactorCurrentPassword} onChange={e=>setTwoFactorCurrentPassword(e.target.value)} autoComplete="current-password" placeholder="Введи пароль NEXUS ID" /></div>
          <div className="profile-actions"><button className="admin-submit" disabled={authBusy || !twoFactorCurrentPassword} onClick={()=>void updateEmailTwoFactor(!email2faEnabled)}>{email2faEnabled ? 'Отключить email 2FA' : 'Включить email 2FA'}</button></div>
          {pageMessage && <p className="notice profile-notice">{pageMessage}</p>}
          <div className="profile-actions"><button className="admin-toggle" onClick={() => { localStorage.removeItem('nexus_access_token'); setAuthToken(''); setCurrentUser(null); setAuthIdentities([]); setNeedsRegistration(false); setNeedsPublicNickname(false); setAuthView('signin'); setGoogleFallback(false); window.location.reload(); }}>Выйти из аккаунта</button></div>
        </div></> : <div className="profile-guest-state"><div className="profile-guest-icon"><UserRound size={22}/></div><div><b>Твой профиль NEXUSPLAY</b><p>Войди, чтобы управлять аккаунтом, сохранять избранное, отслеживать заказы и настраивать публичную страницу.</p><button type="button" className="admin-toggle" onClick={()=>document.querySelector('.auth-card')?.scrollIntoView({behavior:'smooth',block:'center'})}>Перейти ко входу</button></div></div>}</section>}

    {tab === 'admin' && isAdmin && <section className="panel-page">
      <div className="panel-heading"><span className="admin-badge">ADMIN PANEL</span><h2>Управление маркетплейсом</h2><p>Заявки продавцов, модерация товаров и управление каталогом.</p><button type="button" className="admin-toggle" onClick={() => void reloadAdminMarketplace()} disabled={adminQueueRefreshing}>{adminQueueRefreshing ? 'Обновляем…' : 'Обновить очередь'}</button></div>
      {pageMessage && <p className="notice">{pageMessage}</p>}
      <div className="admin-panel-tabs" role="tablist" aria-label="Разделы модерации">
        <button type="button" role="tab" aria-selected={adminPanelTab === 'overview'} className={adminPanelTab === 'overview' ? 'active' : ''} onClick={() => setAdminPanelTab('overview')}><ClipboardList size={15}/> Обзор</button>
        <button type="button" role="tab" aria-selected={adminPanelTab === 'shops'} className={adminPanelTab === 'shops' ? 'active' : ''} onClick={() => setAdminPanelTab('shops')}><Store size={15}/> Магазины пользователей <span className="admin-panel-tab-count">{adminSellerProfiles.filter(item => item.status === 'pending').length}</span></button>
        <button type="button" role="tab" aria-selected={adminPanelTab === 'official'} className={adminPanelTab === 'official' ? 'active' : ''} onClick={() => setAdminPanelTab('official')}><BadgeCheck size={15}/> NEXUS Official</button>
        {isOwner && <button type="button" role="tab" aria-selected={adminPanelTab === 'revenue'} className={adminPanelTab === 'revenue' ? 'active' : ''} onClick={() => setAdminPanelTab('revenue')}><Ticket size={15}/> Комиссии и промокоды</button>}
      </div>
      {adminPanelTab === 'revenue' && isOwner ? <div className="nexus-admin-revenue">
        <section className="admin-card"><div className="status-line"><div><small className="auth-section-kicker">NEXUS COMMISSION</small><h3>Комиссионные ставки</h3><p className="muted">Изменения применяются к новым операциям. Уже зафиксированные комиссии не пересчитываются.</p></div><Ticket size={22}/></div>
          <div className="admin-row"><div className="admin-field"><label>Комиссия обычных сделок, %</label><input type="number" min="0" max="100" step="0.1" value={commissionDealDraft} onChange={e=>setCommissionDealDraft(e.target.value)}/></div><div className="admin-field"><label>Комиссия Steam, %</label><input type="number" min="0" max="100" step="0.1" value={commissionSteamDraft} onChange={e=>setCommissionSteamDraft(e.target.value)}/></div></div>
          <button type="button" className="admin-submit" disabled={commissionSaving} onClick={()=>void saveCommissionRates()}>{commissionSaving ? 'Сохраняем…' : 'Сохранить комиссии'}</button>
          <div className="nexus-commission-total-grid">{Object.entries(commissionDashboard?.totals_minor || {}).map(([currency,amount])=><div key={currency}><small>Начислено · {currency}</small><b>{money(amount,currency)}</b></div>)}{!Object.keys(commissionDashboard?.totals_minor || {}).length && <p className="muted">Начислений пока нет.</p>}</div>
        </section>
        <section className="admin-card"><div className="status-line"><div><small className="auth-section-kicker">PLATFORM PROMOTIONS</small><h3>Общие промокоды NEXUSPLAY</h3><p className="muted">Создавать и отключать общие скидочные коды может только владелец платформы.</p></div><Ticket size={21}/></div>
          <form className="admin-form nexus-promo-form" onSubmit={createPromoCode}><div className="admin-field"><label>Код</label><input value={promoDraft.code} onChange={e=>setPromoDraft(v=>({...v,code:e.target.value.toUpperCase()}))} minLength={3} maxLength={24} pattern="[A-Za-z0-9_-]+" required placeholder="NEXUS10"/></div><div className="admin-field"><label>Скидка, %</label><input type="number" min="1" max="90" value={promoDraft.discount_percent} onChange={e=>setPromoDraft(v=>({...v,discount_percent:e.target.value}))} required/></div><div className="admin-field"><label>Лимит использований</label><input type="number" min="1" max="1000000" value={promoDraft.max_uses} onChange={e=>setPromoDraft(v=>({...v,max_uses:e.target.value}))} placeholder="Без лимита"/></div><div className="admin-field"><label>Действует до</label><input type="datetime-local" value={promoDraft.expires_at} onChange={e=>setPromoDraft(v=>({...v,expires_at:e.target.value}))}/></div><button className="admin-submit" disabled={promoSaving}>{promoSaving ? 'Создаём…' : 'Создать общий промокод'}</button></form>
          <div className="nexus-promo-list">{promoCodes.length ? promoCodes.map(code=><div key={code.id}><span><b>{code.code}</b><small>{code.discount_percent}% скидка · {code.uses_count}/{code.max_uses ?? '∞'} использований{code.expires_at ? ` · до ${new Date(code.expires_at).toLocaleDateString('ru-RU')}` : ''}</small></span><span>{code.is_active ? <b className="nexus-promo-active">Активен</b> : <b className="muted">Отключён</b>}{code.is_active && <button type="button" className="review-reject" onClick={()=>void disablePromoCode(code.id)}>Отключить</button>}</span></div>) : <p className="muted">Промокодов пока нет.</p>}</div>
        </section>
        <section className="admin-card"><div className="status-line"><div><small className="auth-section-kicker">STEAM TOP-UP ORDERS</small><h3>Заказы Steam</h3></div><span className="status-pill">Поставщик: {steamCatalog?.supplier_ready ? 'подключён' : 'не настроен'}</span></div>
          {commissionDashboard?.steam_orders?.length ? <div className="admin-products">{commissionDashboard.steam_orders.map(order=><div className="admin-product" key={order.id}><div><b>#{order.id} · {order.steam_login} · {order.region}</b><small>Номинал: {money(order.amount_minor,order.currency)} · Себестоимость: {money(order.supplier_cost_minor,order.currency)} · Комиссия: {money(order.platform_commission_minor,order.currency)} · Итого: {money(order.total_minor,order.currency)}{order.promo_code ? ` · Промокод ${order.promo_code}: −${money(order.promo_discount_minor,order.currency)}` : ''}<br/>Статус: {order.status} · {new Date(order.created_at).toLocaleString('ru-RU')}</small></div></div>)}</div> : <p className="muted">Steam-заказов пока нет.</p>}
        </section>
        <section className="admin-card"><h3>Журнал комиссий</h3>{commissionDashboard?.entries?.length ? <div className="admin-products">{commissionDashboard.entries.map(entry=><div className="admin-product" key={entry.id}><div><b>{entry.source_type === 'steam' ? 'Steam Top-Up' : 'Safe Deal'} · #{entry.source_id}</b><small>Оборот: {money(entry.gross_minor,entry.currency)} · Комиссия: {money(entry.commission_minor,entry.currency)} ({entry.rate_percent}%)<br/>{entry.status} · {new Date(entry.created_at).toLocaleString('ru-RU')}</small></div></div>)}</div> : <p className="muted">Начислений пока нет.</p>}</section>
      </div> : adminPanelTab === 'shops' ? <div className="admin-card admin-shop-moderation-card">
        <div className="status-line admin-shop-moderation-heading"><div><h3>Модерация магазинов пользователей</h3><p className="muted">Проверяй заявки, редактируй публичные данные, логотипы и управляй статусом обычных магазинов. Товары NEXUS в этом разделе не отображаются.</p></div><button type="button" className="admin-toggle" onClick={() => void reloadAdminMarketplace()}><RefreshCw size={14}/> Обновить</button></div>
        <div className="admin-shop-toolbar">
          <div className="admin-field"><label>Поиск магазина</label><input value={adminShopQuery} onChange={event => setAdminShopQuery(event.target.value)} placeholder="Название или Telegram ID"/></div>
          <div className="admin-field"><label>Статус магазина</label><select value={adminShopFilter} onChange={event => setAdminShopFilter(event.target.value as typeof adminShopFilter)}><option value="all">Все магазины</option><option value="pending">На проверке</option><option value="approved">Одобрены</option><option value="rejected">Отклонены</option><option value="suspended">Приостановлены</option></select></div>
        </div>
        <div className="admin-shop-summary"><span>Всего магазинов: <b>{adminSellerProfiles.length}</b></span><span>На проверке: <b>{adminSellerProfiles.filter(item => item.status === 'pending').length}</b></span><span>Одобрено: <b>{adminSellerProfiles.filter(item => item.status === 'approved').length}</b></span></div>
        <div className="admin-shop-list">
          {adminSellerProfiles.filter(shop => (adminShopFilter === 'all' || shop.status === adminShopFilter) && (`${shop.shop_name} ${shop.telegram_id}`.toLowerCase().includes(adminShopQuery.trim().toLowerCase()))).length === 0
            ? <div className="admin-shop-empty"><Store size={22}/><b>Магазины не найдены</b><span>Попробуй другой статус или поисковый запрос.</span></div>
            : adminSellerProfiles.filter(shop => (adminShopFilter === 'all' || shop.status === adminShopFilter) && (`${shop.shop_name} ${shop.telegram_id}`.toLowerCase().includes(adminShopQuery.trim().toLowerCase()))).map(shop => <article className="admin-shop-review-card" key={shop.id}>
              <div className="admin-shop-review-main">
                <span className="admin-shop-review-avatar">{shop.shop_image_url ? <img src={imageSrc(shop.shop_image_url)} alt=""/> : <Store size={20}/>}</span>
                <div className="admin-shop-review-info"><div className="admin-shop-review-title"><b>{shop.shop_name}</b><span className={`status-pill status-${shop.status}`}>{statusText(shop.status)}</span></div><small>Магазин #{shop.id} · Telegram ID: {shop.telegram_id}</small><p>{shop.description?.trim() || 'Описание магазина не заполнено.'}</p>{shop.created_at && <small>Заявка создана: {new Date(shop.created_at).toLocaleString('ru-RU')}</small>}</div>
              </div>
              <div className="admin-shop-review-actions">
                <button type="button" className="admin-action-edit" onClick={() => openAdminShopEditor(shop)}><Pencil size={13}/> Редактировать магазин</button>
                {shop.status !== 'approved' && <button type="button" className="review-approve" onClick={() => void changeAdminShopStatus(shop, 'approved')}><CheckCircle2 size={14}/> {shop.status === 'suspended' ? 'Возобновить' : 'Одобрить'}</button>}
                {shop.status === 'approved' && <button type="button" className="review-reject" onClick={() => void changeAdminShopStatus(shop, 'suspended')}><EyeOff size={14}/> Приостановить</button>}
                {shop.status === 'pending' && <button type="button" className="review-reject" onClick={() => void changeAdminShopStatus(shop, 'rejected')}><XCircle size={14}/> Отклонить</button>}
              </div>
            </article>)}
        </div>
      </div> : adminPanelTab === 'official' ? <div className="admin-card nexus-official-admin-card">
        <div className="status-line"><div><h3>Магазин NEXUS Official</h3><p className="muted">Управляй публичным названием, описанием и логотипом официального магазина. Изменения появятся в карточках и на страницах товаров NEXUS.</p></div><button type="button" className="admin-toggle" onClick={openOfficialStoreEditor}><Pencil size={14}/> Редактировать магазин</button></div>
        <div className="admin-shop-review-card nexus-official-admin-preview">
          <div className="admin-shop-review-main"><span className="admin-shop-review-avatar">{officialStoreProfile.shop_image_url ? <img src={imageSrc(officialStoreProfile.shop_image_url)} alt="Логотип NEXUS Official"/> : <BadgeCheck size={21}/>}</span><div className="admin-shop-review-info"><div className="admin-shop-review-title"><b>{officialStoreProfile.shop_name || 'NEXUS Store'}</b><span className="nexus-official-badge"><ShieldCheck size={13}/><span>Официальный магазин NEXUS PLAYER</span></span></div><small>Официальный магазин платформы · {storeProducts.length} товаров</small><p>{officialStoreProfile.description?.trim() || 'Описание официального магазина пока не заполнено.'}</p></div></div>
        </div>
      <div className="admin-card"><h3>Товары NEXUS Official ({storeProducts.length})</h3>
        <form className="admin-form" onSubmit={submitAdminProduct}>
          <div className="admin-field"><label>Название товара</label><input value={adminTitle} onChange={e => setAdminTitle(e.target.value)} minLength={2} maxLength={160} required placeholder="Например, Steam Gift Card" /></div>
          <div className="admin-field"><label>Категория</label><select value={adminCategory} onChange={e => setAdminCategory(e.target.value)}><option value="digital">Цифровые товары</option><option value="gaming">Игровые товары</option><option value="services">Услуги</option></select></div>
          <div className="admin-field"><label>Тип предложения</label><select value={adminProductType} onChange={e=>setAdminProductType(e.target.value)}><option value="account">Игровой аккаунт</option><option value="account_topup">Пополнение аккаунта</option><option value="digital_key">Цифровой ключ / код</option><option value="gift_card">Подарочная карта</option><option value="service">Услуга</option><option value="other">Другое</option></select></div>
          <div className="seller-type-fields"><div className="admin-field"><label>Платформа / игра</label><input value={adminProductDetails.platform} onChange={e=>setAdminProductDetails(v=>({...v,platform:e.target.value}))} placeholder="Steam, Xbox, PlayStation…"/></div>{(adminProductType === 'account' || adminProductType === 'account_topup' || adminProductType === 'digital_key' || adminProductType === 'gift_card') && <div className="admin-field"><label>{adminProductType === 'digital_key' ? 'Регион активации' : 'Регион'}</label><select value={PRODUCT_REGIONS.some(([key])=>key === adminProductDetails.region) ? adminProductDetails.region : 'Other'} onChange={e=>{const region=e.target.value;setAdminRegionCustom(region==='Other'?'':adminRegionCustom);setAdminProductDetails(v=>({...v,region,...(adminProductType==='gift_card'?{card_currency:defaultGiftCardCurrency(region)}:{})}));}}>{PRODUCT_REGIONS.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>{adminProductDetails.region==='Other' || (!PRODUCT_REGIONS.some(([key])=>key===adminProductDetails.region) && adminProductDetails.region) ? <input value={adminRegionCustom || (adminProductDetails.region==='Other'?'':adminProductDetails.region)} onChange={e=>{setAdminRegionCustom(e.target.value);setAdminProductDetails(v=>({...v,region:e.target.value}));}} placeholder="Укажи регион" required/> : null}</div>}{(adminProductType === 'account_topup' || adminProductType === 'gift_card') && <div className="admin-field"><label>{adminProductType === 'gift_card' ? 'Номинал карты' : 'Сумма пополнения'}</label><input type={adminProductType==='gift_card'?'number':'text'} min={adminProductType==='gift_card'?'0.01':undefined} step={adminProductType==='gift_card'?'0.01':undefined} value={adminProductDetails.denomination} onChange={e=>setAdminProductDetails(v=>({...v,denomination:e.target.value}))} placeholder={adminProductType==='gift_card'?'Например, 20':'Например, 20'}/></div>}{adminProductType==='gift_card' && <div className="admin-field"><label>Валюта карты</label><select value={adminProductDetails.card_currency || defaultGiftCardCurrency(adminProductDetails.region)} onChange={e=>setAdminProductDetails(v=>({...v,card_currency:e.target.value}))}>{giftCardCurrenciesForRegion(adminProductDetails.region).map(currency=><option key={currency} value={currency}>{currency}</option>)}</select></div>}{adminProductType === 'account' && <div className="admin-field"><label>Уровень / характеристики</label><input value={adminProductDetails.level} onChange={e=>setAdminProductDetails(v=>({...v,level:e.target.value}))} placeholder="Уровень, игры, ограничения…"/></div>}{adminProductType === 'account_topup' && <div className="admin-field"><label>Логин получателя (без пароля)</label><input value={adminProductDetails.target_login} onChange={e=>setAdminProductDetails(v=>({...v,target_login:e.target.value}))} placeholder="Логин аккаунта"/></div>}<div className="admin-field"><label>Дополнительные параметры</label><input value={adminProductDetails.notes} onChange={e=>setAdminProductDetails(v=>({...v,notes:e.target.value}))} placeholder="Ограничения и способ передачи"/></div></div>
          <div className="admin-field"><label>Описание</label><textarea value={adminDescription} onChange={e => setAdminDescription(e.target.value)} placeholder="Описание товара..." /></div>
          <div className="admin-row"><div className="admin-field"><label>Цена</label><input type="number" min="0.01" step="0.01" value={adminPrice} onChange={e => setAdminPrice(e.target.value)} required placeholder="990" /></div><div className="admin-field"><label>Валюта</label><select value={adminCurrency} onChange={e => setAdminCurrency(e.target.value)}><option value="RUB">RUB</option><option value="USD">USD</option><option value="EUR">EUR</option></select></div></div>
          <div className="admin-field"><label>Ссылка на изображение (необязательно)</label><input type="url" value={adminImageUrl} onChange={e => setAdminImageUrl(e.target.value)} placeholder="https://example.com/image.jpg" /></div>
          <div className="admin-field"><label>Или загрузить обложку товара</label><label className="admin-image-upload">{adminImageDataUrl ? <img src={adminImageDataUrl} alt="Предпросмотр обложки"/> : <span><ImagePlus size={18}/> Выбрать фотографию</span>}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={async e=>{const file=e.target.files?.[0];if(file){try{setAdminImageDataUrl(await readImageDataUrl(file));}catch(error){setPageMessage((error as Error).message);}}e.currentTarget.value='';}}/></label>{adminImageDataUrl && <button type="button" className="seller-edit-quiet-button" onClick={()=>setAdminImageDataUrl('')}><ImageOff size={14}/> Убрать выбранное фото</button>}<small className="muted">Одна обложка · JPG, PNG или WEBP · до 5 МБ.</small></div>
          <div className="admin-field"><label>Способ выдачи</label><select value={adminDelivery} onChange={e => setAdminDelivery(e.target.value)}><option value="manual">Вручную</option><option value="automatic">Автоматически</option></select></div>
          <div className="admin-field"><label>Остаток NEXUS Official, шт.</label><input type="number" min="0" max="100000" step="1" value={adminStockQuantity} onChange={e => setAdminStockQuantity(e.target.value)} required/><small className="muted">Для уникального аккаунта укажи 1. При нуле товар останется без возможности добавления в корзину.</small></div>
          <details className="admin-optional-product-fields"><summary>Дополнительная информация для покупателя <span>Необязательно</span></summary><div className="admin-optional-product-grid">
            <div className="admin-field"><label>Условия покупки</label><textarea rows={3} value={adminListingExtra.purchase_conditions} onChange={e=>setAdminListingExtra(v=>({...v,purchase_conditions:e.target.value}))} placeholder="Что важно знать перед покупкой?"/></div>
            <div className="admin-field"><label>Способ получения товара</label><textarea rows={3} value={adminListingExtra.delivery_method_details} onChange={e=>setAdminListingExtra(v=>({...v,delivery_method_details:e.target.value}))} placeholder="Как покупатель получит товар?"/></div>
            <div className="admin-field"><label>Сроки выполнения заказа</label><textarea rows={3} value={adminListingExtra.fulfillment_time} onChange={e=>setAdminListingExtra(v=>({...v,fulfillment_time:e.target.value}))} placeholder="Например, 15–30 минут"/></div>
            <div className="admin-field"><label>Гарантии продавца</label><textarea rows={3} value={adminListingExtra.seller_guarantees} onChange={e=>setAdminListingExtra(v=>({...v,seller_guarantees:e.target.value}))} placeholder="Какие гарантии предоставляются?"/></div>
            <div className="admin-field"><label>Правила возврата</label><textarea rows={3} value={adminListingExtra.return_policy} onChange={e=>setAdminListingExtra(v=>({...v,return_policy:e.target.value}))} placeholder="Условия возврата"/></div>
            <div className="admin-field"><label>Дополнительные инструкции</label><textarea rows={3} value={adminListingExtra.additional_instructions} onChange={e=>setAdminListingExtra(v=>({...v,additional_instructions:e.target.value}))} placeholder="Другие важные детали"/></div>
          </div></details>
          <button className="admin-submit" disabled={adminSaving}>{adminSaving ? 'Сохраняем...' : 'Добавить товар (сначала скрытый)'}</button>
        </form>
        <div className="admin-products">{storeProducts.map(p => <div className="admin-product admin-review-item admin-managed-product" key={p.id}>
          <div className="admin-managed-product-main">{p.image_url ? <img className="admin-managed-product-thumb" src={imageSrc(p.image_url)} alt=""/> : <span className="admin-managed-product-thumb admin-managed-product-placeholder"><Gift size={18}/></span>}<div><b>{p.title}</b><small>{p.category} · {p.delivery_type === 'automatic' ? 'Автоматически' : 'Вручную'} · {p.active ? 'Опубликован' : 'Отключён'} · Остаток: {productAvailableStock(p)} шт.<br/>{money(p.price_minor, p.currency)}</small></div></div>
          <div className="admin-product-actions admin-managed-product-actions"><div className="admin-action-line"><button className="admin-action-edit" onClick={() => editSellerProduct(p, 'admin-store')}><Pencil size={13}/> Редактировать</button><button className="admin-action-delete" onClick={() => void deleteAdminStoreProduct(p)}><Trash2 size={13}/> Удалить</button></div><button className="admin-toggle" onClick={() => void toggleOwnerProduct(p)}>{p.active ? <><EyeOff size={13}/> Снять с публикации</> : <><Eye size={13}/> Опубликовать</>}</button></div>
        </div>)}</div>
      </div>
      </div> : <>
      {isOwner && <div className="admin-card">
        <h3>Управление доступом модераторов</h3>
        <p className="muted">Только главный администратор может выдавать и отзывать права. Указывать нужно ID существующего аккаунта NEXUS из профиля, а не никнейм или email.</p>
        <form className="admin-form" onSubmit={grantModerator}>
          <div className="admin-field"><label>ID аккаунта NEXUS</label><input inputMode="numeric" pattern="[0-9]{1,19}" value={moderatorTargetAccountId} onChange={event => setModeratorTargetAccountId(event.target.value)} placeholder="ID аккаунта пользователя" required /></div>
          <button className="admin-submit" disabled={moderatorSaving}>{moderatorSaving ? 'Сохраняем...' : 'Назначить модератором'}</button>
        </form>
        <h4>Назначенные модераторы ({moderatorAccounts.length})</h4>
        {moderatorAccounts.length === 0 ? <p className="muted">Модераторы ещё не назначены.</p> : <div className="admin-products">{moderatorAccounts.map(moderator => <div className="admin-product admin-review-item" key={moderator.account_id}>
          <div><b>{moderator.nickname}</b><small>ID аккаунта: {moderator.account_id}<br />Назначен: {new Date(moderator.granted_at).toLocaleString('ru-RU')}</small></div>
          <div className="admin-product-actions"><button className="review-reject" disabled={moderatorSaving} onClick={() => void revokeModerator(moderator.account_id)}>Отозвать права</button></div>
        </div>)}</div>}
      </div>}
      <div className="admin-card"><h3>Журнал действий администраторов</h3><p className="muted">Последние привилегированные действия: блокировки, решения по спорам и модерация.</p>
        {adminAudit.length === 0 ? <p className="muted">Записей пока нет.</p> : <div className="admin-products">{adminAudit.slice(0,30).map(row=><div className="admin-product" key={row.id}><div><b>{row.action} · {row.target_type} #{row.target_id}</b><small>Admin {row.admin_telegram_id} · {row.details || '—'}<br/>{new Date(row.created_at).toLocaleString('ru-RU')}</small></div></div>)}</div>}
      </div>
      <div className="admin-card nexus-admin-chat-cases">
        <div className="status-line"><div><h3>Жалобы на переписки ({adminChatReports.length})</h3><p className="muted">Модератор видит только диалоги с открытой жалобой или спором. Каждый просмотр записывается в журнал.</p></div><button className="admin-toggle" type="button" onClick={() => void refreshAdminChatReports()}><RefreshCw size={14}/> Обновить</button></div>
        {adminChatReports.length === 0 ? <p className="muted">Открытых жалоб и споров по перепискам нет.</p> : <div className="admin-products">{adminChatReports.map((row:any) => <div className="admin-product admin-review-item" key={row.id}>
          <div><b>Чат #{row.id} · {row.product_title}</b><small>Покупатель: {row.buyer_label} · Продавец: {row.seller_label}<br/>Магазин: {row.seller_shop_name}<br/>{row.report_reason ? `Жалоба: ${row.report_reason}` : 'Основание: открытый спор по Safe Deal'}<br/>{row.access_basis || ''}</small></div>
          <div className="admin-product-actions"><button className="review-approve" type="button" disabled={adminChatBusy} onClick={() => void openAdminReportedChat(row.id)}>Открыть по делу</button>{row.report_status !== 'resolved' && row.report_status !== 'none' && <button className="review-reject" type="button" onClick={() => void resolveAdminChatReport(row.id)}>Закрыть жалобу</button>}</div>
        </div>)}</div>}
        {adminChatSelected !== null && <div className="nexus-admin-chat-view"><div className="status-line"><b>Переписка #{adminChatSelected}</b><button type="button" className="admin-toggle" onClick={() => {setAdminChatSelected(null);setAdminChatMessages([]);}}>Закрыть просмотр</button></div><p className="muted">Просмотр зафиксирован в журнале действий администраторов.</p>{adminChatBusy ? <p className="muted">Загружаем…</p> : adminChatMessages.length === 0 ? <p className="muted">Сообщений пока нет.</p> : adminChatMessages.map(message=><div className="nexus-admin-chat-message" key={message.id}><div className="nexus-admin-chat-message-head"><span className="nexus-chat-message-avatar">{message.author_avatar_url ? <img src={imageSrc(message.author_avatar_url)} alt=""/> : <UserRound size={14}/>}</span><b>{message.author_label}</b><small>{new Date(message.created_at).toLocaleString('ru-RU')}</small></div><p>{message.body}</p></div>)}</div>}
      </div>
      {isOwner && <div className="admin-card"><h3>Расширенный просмотр переписки (главный администратор)</h3><p className="muted">Для просмотра диалога без открытой жалобы укажи ID переписки и обязательное обоснование. Просмотр будет записан в аудит.</p><form className="admin-form" onSubmit={ownerOpenAnyChat}><div className="admin-field"><label>ID переписки</label><input value={ownerChatId} onChange={e=>setOwnerChatId(e.target.value)} inputMode="numeric" pattern="[0-9]+" required/></div><div className="admin-field"><label>Обоснование доступа</label><input value={ownerChatReason} onChange={e=>setOwnerChatReason(e.target.value)} minLength={5} maxLength={500} required placeholder="Например: расследование обращения #123"/></div><button className="admin-submit" disabled={adminChatBusy}>{adminChatBusy ? 'Открываем…' : 'Открыть с записью в аудит'}</button></form></div>}
      <div className="admin-card">
        <h3>Пользователи ({adminUsers.length})</h3>
        <p className="muted">Поиск по NEXUS ID или никнейму. Постоянная/временная блокировка доступна администрации; финансовые ограничения — только главному администратору. Пока платёжный провайдер не подключён, блокировка приостанавливает новые Safe Deal и будущие выплаты, но не меняет денежный остаток.</p>
        <form className="admin-form" onSubmit={searchAdminUsers}>
          <div className="admin-field"><label>Найти аккаунт</label><input value={adminUserQuery} onChange={e => setAdminUserQuery(e.target.value)} maxLength={32} placeholder="NEXUS ID или никнейм, например @Egor_Play" /></div>
          <div className="admin-row"><button className="admin-submit" type="submit" disabled={adminUserSearchBusy}>{adminUserSearchBusy ? 'Ищем...' : 'Найти аккаунт'}</button><button className="admin-toggle" type="button" onClick={() => void showAllAdminUsers()} disabled={adminUserSearchBusy}>Показать всех</button></div>
        </form>
        <div className="admin-field"><label>Причина блокировки / финансового ограничения</label><input value={moderationReason} onChange={e => setModerationReason(e.target.value)} maxLength={500} placeholder="Например: нарушение правил маркетплейса" /></div>
        <div className="admin-field"><label>Длительность временной блокировки (часы)</label><input type="number" min="1" max="8760" value={temporaryHours} onChange={e => setTemporaryHours(e.target.value)} /></div>
        <div className="admin-products">{adminUsers.length === 0 ? <p className="muted">Пользователи не найдены. Используй поиск по никнейму или ID.</p> : adminUsers.map(u => <div className="admin-product admin-review-item" key={u.account_id}>
          <div><b>{u.nickname ? `@${u.nickname}` : (u.first_name || 'Пользователь')} {u.nickname && u.first_name ? `· ${u.first_name}` : ''}{u.username ? ` · Telegram @${u.username}` : ''}</b><small>ID аккаунта: {u.account_id}<br />{u.is_banned ? 'Заблокирован навсегда' : u.blocked_until ? `Временно заблокирован до ${new Date(u.blocked_until).toLocaleString('ru-RU')}` : 'Активен'}{u.reason ? ` · Причина: ${u.reason}` : ''}<br />{u.funds_frozen ? `Выплаты приостановлены${u.funds_freeze_reason ? ` · Причина: ${u.funds_freeze_reason}` : ''}` : 'Выплаты не ограничены'}</small></div>
          <div className="admin-product-actions">
            {(!u.is_banned && !u.blocked_until) && <><button className="review-reject" onClick={() => void moderateUser(u, 'temporary_block')}>Блок на {temporaryHours || '24'} ч.</button><button className="review-reject" onClick={() => void moderateUser(u, 'ban')}>Забанить</button></>}
            {(u.is_banned || u.blocked_until) && <button className="review-approve" onClick={() => void moderateUser(u, 'unban')}>Разблокировать</button>}
            {isOwner && (u.funds_frozen
              ? <button className="review-approve" onClick={() => void controlUserFunds(u, 'unfreeze')}>Возобновить выплаты</button>
              : <button className="review-reject" onClick={() => void controlUserFunds(u, 'freeze')}>Приостановить выплаты</button>)}
          </div>
        </div>)}</div>
      </div>
      <div className="admin-card"><h3>Заявки продавцов ({sellerApplications.length})</h3>
        <div className="admin-products">{sellerApplications.length === 0 ? <p className="muted">Новых заявок нет.</p> : sellerApplications.map(s => <div className="admin-product admin-review-item" key={s.id}>
          <div><b>{s.shop_name}</b><small>Telegram ID: {s.telegram_id}<br />{s.description || 'Без описания'}</small></div>
          <div className="admin-product-actions"><button className="review-approve" onClick={() => void reviewSeller(s, 'approved')}><CheckCircle2 size={14} /> Одобрить</button><button className="review-reject" onClick={() => void reviewSeller(s, 'rejected')}><XCircle size={14} /> Отклонить</button></div>
        </div>)}</div>
      </div>
      <div className="admin-card"><h3>Товары продавцов ({adminMarketplaceProducts.length})</h3>
        <p className="muted">Здесь доступны те же инструменты управления объявлением, что и в кабинете магазина: редактирование, обложка, публикация и удаление. Решения модерации сохраняются отдельно.</p>
        <div className="admin-products">{adminMarketplaceProducts.length === 0 ? <p className="muted">Пока нет товаров продавцов.</p> : adminMarketplaceProducts.map(p => <div className="admin-product admin-review-item admin-managed-product" key={p.id}>
          <div className="admin-managed-product-main">{p.image_url ? <img className="admin-managed-product-thumb" src={imageSrc(p.image_url)} alt=""/> : <span className="admin-managed-product-thumb admin-managed-product-placeholder"><Gift size={18}/></span>}<div><b>{p.title}</b><small>{p.seller_shop_name} · {money(p.price_minor, p.currency)}<br />{productStatusText(p.moderation_status)}{p.active ? ' · Опубликован' : ' · Скрыт'}</small></div></div>
          <div className="admin-product-actions admin-managed-product-actions">
            <div className="admin-action-line"><button className="admin-action-edit" onClick={() => editSellerProduct(p, 'admin-marketplace')}><Pencil size={13}/> Редактировать</button><button className="admin-action-delete" onClick={() => void deleteAdminMarketplaceProduct(p)}><Trash2 size={13}/> Удалить</button></div>
            <div className="admin-action-line">{p.moderation_status !== 'approved' && <button className="review-approve" onClick={() => void reviewMarketplaceProduct(p, 'approved')}><CheckCircle2 size={14}/> Одобрить</button>}{p.moderation_status !== 'rejected' && <button className="review-reject" onClick={() => void reviewMarketplaceProduct(p, 'rejected')}><XCircle size={14}/> Отклонить</button>}</div>
            {p.moderation_status === 'approved' && <button className="admin-toggle" onClick={() => void toggleAdminMarketplaceProduct(p)}>{p.active ? 'Снять с публикации' : 'Опубликовать'}</button>}
          </div>
        </div>)}</div>
      </div>
      </>}
    </section>}

    {officialStoreEditorOpen && <div className="seller-edit-modal-backdrop admin-shop-edit-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !officialStoreSaving) setOfficialStoreEditorOpen(false); }}>
      <section className="seller-edit-modal admin-shop-edit-modal" role="dialog" aria-modal="true" aria-labelledby="official-store-edit-title">
        <header className="seller-edit-modal-header"><div className="seller-edit-modal-heading"><span className="seller-edit-modal-icon"><BadgeCheck size={17}/></span><div><small>АДМИНИСТРИРОВАНИЕ NEXUS</small><h2 id="official-store-edit-title">Редактирование NEXUS Official</h2><p>Эти данные увидят покупатели рядом со всеми официальными товарами.</p></div></div><button type="button" className="seller-edit-close" disabled={officialStoreSaving} onClick={() => setOfficialStoreEditorOpen(false)} aria-label="Закрыть"><X size={19}/></button></header>
        <form className="seller-edit-form" onSubmit={saveOfficialStoreEdit}>
          <div className="seller-edit-form-content">
            <div className="seller-edit-form-section"><div className="seller-edit-section-title"><b>Публичные данные магазина</b><span>Видны всем покупателям</span></div><div className="seller-edit-fields-grid"><div className="admin-field seller-edit-field-wide"><label>Название магазина *</label><input value={officialStoreDraft.shop_name} onChange={event => setOfficialStoreDraft(current => ({...current, shop_name:event.target.value}))} minLength={2} maxLength={80} required/></div><div className="admin-field seller-edit-field-wide"><label>Описание магазина</label><textarea rows={5} maxLength={2000} value={officialStoreDraft.description} onChange={event => setOfficialStoreDraft(current => ({...current, description:event.target.value}))} placeholder="Расскажи покупателям об официальном магазине NEXUS…"/></div></div></div>
            <div className="seller-edit-form-section"><div className="seller-edit-section-title"><b>Логотип магазина</b><span>JPG, PNG или WEBP · до 5 МБ</span></div><div className="seller-edit-cover-row"><div className="seller-edit-cover-preview">{officialStoreImageDataUrl ? <img src={officialStoreImageDataUrl} alt="Новый логотип NEXUS Official"/> : (!officialStoreRemoveImage && officialStoreProfile.shop_image_url ? <img src={imageSrc(officialStoreProfile.shop_image_url)} alt="Текущий логотип NEXUS Official"/> : <div><BadgeCheck size={22}/><span>Без логотипа</span></div>)}</div><div className="seller-edit-cover-actions"><label className="seller-edit-secondary-button"><ImagePlus size={15}/>{officialStoreImageDataUrl || officialStoreProfile.shop_image_url ? 'Выбрать другое фото' : 'Добавить логотип'}<input type="file" accept="image/png,image/jpeg,image/webp,.jpg,.jpeg,.png,.webp" disabled={officialStoreSaving} onChange={async event => { const input = event.currentTarget; const file = input.files?.[0]; input.value = ''; if (!file) return; setOfficialStoreError(''); try { setOfficialStoreImageDataUrl(await readImageDataUrl(file)); setOfficialStoreRemoveImage(false); } catch(error) { setOfficialStoreError((error as Error).message || 'Не удалось прочитать логотип.'); } }}/></label>{officialStoreProfile.shop_image_url && !officialStoreRemoveImage && <button type="button" className="seller-edit-quiet-button" disabled={officialStoreSaving} onClick={() => {setOfficialStoreRemoveImage(true);setOfficialStoreImageDataUrl('');}}>Убрать логотип</button>}{officialStoreRemoveImage && <button type="button" className="seller-edit-quiet-button" disabled={officialStoreSaving} onClick={() => setOfficialStoreRemoveImage(false)}>Оставить текущий логотип</button>}</div></div></div>
            {officialStoreError && <div className="seller-edit-cover-error" role="alert">{officialStoreError}</div>}
          </div>
          <footer className="seller-edit-modal-footer"><button type="button" className="seller-edit-cancel" disabled={officialStoreSaving} onClick={() => setOfficialStoreEditorOpen(false)}>Отмена</button><button type="submit" className="seller-edit-save" disabled={officialStoreSaving}>{officialStoreSaving ? 'Сохраняем…' : 'Сохранить NEXUS Official'}</button></footer>
        </form>
      </section>
    </div>}

    {editingAdminShop && <div className="seller-edit-modal-backdrop admin-shop-edit-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !adminShopSaving) setEditingAdminShop(null); }}>
      <section className="seller-edit-modal admin-shop-edit-modal" role="dialog" aria-modal="true" aria-labelledby="admin-shop-edit-title">
        <header className="seller-edit-modal-header"><div className="seller-edit-modal-heading"><span className="seller-edit-modal-icon"><Store size={17}/></span><div><small>МОДЕРАЦИЯ МАГАЗИНОВ</small><h2 id="admin-shop-edit-title">Редактирование магазина</h2><p>Измени публичное название, описание и фотографию магазина.</p></div></div><button type="button" className="seller-edit-close" disabled={adminShopSaving} onClick={() => setEditingAdminShop(null)} aria-label="Закрыть"><X size={19}/></button></header>
        <form className="seller-edit-form" onSubmit={saveAdminShopEdit}>
          <div className="seller-edit-form-content">
            <div className="seller-edit-form-section"><div className="seller-edit-section-title"><b>Данные магазина</b><span>Поля видны покупателям</span></div>
              <div className="seller-edit-fields-grid"><div className="admin-field seller-edit-field-wide"><label>Название магазина *</label><input value={adminShopDraft.shop_name} onChange={event => setAdminShopDraft(current => ({...current, shop_name:event.target.value}))} minLength={2} maxLength={80} required/></div><div className="admin-field seller-edit-field-wide"><label>Описание магазина</label><textarea rows={5} maxLength={2000} value={adminShopDraft.description} onChange={event => setAdminShopDraft(current => ({...current, description:event.target.value}))} placeholder="Описание магазина, специализация и условия работы…"/></div></div>
            </div>
            <div className="seller-edit-form-section"><div className="seller-edit-section-title"><b>Фотография магазина</b><span>JPG, PNG или WEBP · до 5 МБ</span></div><div className="seller-edit-cover-row"><div className="seller-edit-cover-preview">{adminShopImageDataUrl ? <img src={adminShopImageDataUrl} alt="Новая фотография магазина"/> : (!adminShopRemoveImage && editingAdminShop.shop_image_url ? <img src={imageSrc(editingAdminShop.shop_image_url)} alt="Текущая фотография магазина"/> : <div><ImagePlus size={22}/><span>Без фотографии</span></div>)}</div><div className="seller-edit-cover-actions"><label className="seller-edit-secondary-button"><ImagePlus size={15}/>{adminShopImageDataUrl || editingAdminShop.shop_image_url ? 'Выбрать другое фото' : 'Добавить фото'}<input type="file" accept="image/png,image/jpeg,image/webp,.jpg,.jpeg,.png,.webp" disabled={adminShopSaving} onChange={async event => { const input = event.currentTarget; const file = input.files?.[0]; input.value = ''; if (!file) return; setAdminShopError(''); try { setAdminShopImageDataUrl(await readImageDataUrl(file)); setAdminShopRemoveImage(false); } catch(error) { setAdminShopError((error as Error).message || 'Не удалось прочитать фотографию.'); } }}/></label>{editingAdminShop.shop_image_url && !adminShopRemoveImage && <button type="button" className="seller-edit-quiet-button" disabled={adminShopSaving} onClick={() => {setAdminShopRemoveImage(true);setAdminShopImageDataUrl('');}}>Убрать фото</button>}{adminShopRemoveImage && <button type="button" className="seller-edit-quiet-button" onClick={() => setAdminShopRemoveImage(false)}>Оставить текущее фото</button>}</div></div></div>
            {adminShopError && <div className="seller-edit-cover-error" role="alert">{adminShopError}</div>}
          </div>
          <footer className="seller-edit-modal-footer"><button type="button" className="seller-edit-cancel" disabled={adminShopSaving} onClick={() => setEditingAdminShop(null)}>Отмена</button><button type="submit" className="seller-edit-save" disabled={adminShopSaving}>{adminShopSaving ? 'Сохраняем…' : 'Сохранить магазин'}</button></footer>
        </form>
      </section>
    </div>}

    {editingProduct && <div className="seller-edit-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !editProductSaving) setEditingProduct(null); }}>
      <section className="seller-edit-modal" role="dialog" aria-modal="true" aria-labelledby="seller-edit-modal-title">
        <header className="seller-edit-modal-header">
          <div className="seller-edit-modal-heading">
            <span className="seller-edit-modal-icon"><Pencil size={17}/></span>
            <div><small>{editProductContext === 'seller' ? 'КАБИНЕТ ПРОДАВЦА' : 'ПАНЕЛЬ МОДЕРАЦИИ'}</small><h2 id="seller-edit-modal-title">Редактирование товара</h2><p>{editProductContext === 'seller' ? 'Измени данные объявления своего магазина.' : 'Управляй всеми параметрами товара прямо из модерации.'}</p></div>
          </div>
          <button type="button" className="seller-edit-close" aria-label="Закрыть" disabled={editProductSaving} onClick={() => setEditingProduct(null)}><X size={19}/></button>
        </header>
        <form className="seller-edit-form" onSubmit={saveSellerProductEdit}>
          <div className="seller-edit-form-content">
            <div className="seller-edit-form-section">
              <div className="seller-edit-section-title"><b>Основная информация</b><span>Обязательные поля отмечены *</span></div>
              <div className="seller-edit-fields-grid">
                <div className="admin-field seller-edit-field-wide"><label>Название товара *</label><input value={editProductDraft.title} onChange={e => setEditProductDraft(d => ({...d, title:e.target.value}))} minLength={2} maxLength={160} required placeholder="Название товара"/></div>
                <div className="admin-field"><label>Категория</label><select value={editProductDraft.category} onChange={e => setEditProductDraft(d => ({...d, category:e.target.value}))}><option value="digital">Цифровые товары</option><option value="gaming">Игровые товары</option><option value="services">Услуги</option></select></div>
                <div className="admin-field"><label>Цена *</label><input type="number" min="0.01" step="0.01" value={editProductDraft.price} onChange={e => setEditProductDraft(d => ({...d, price:e.target.value}))} required placeholder="990"/></div>
                <div className="admin-field"><label>Валюта</label><select value={editProductDraft.currency} onChange={e => setEditProductDraft(d => ({...d, currency:e.target.value}))}><option value="RUB">RUB</option><option value="USD">USD</option><option value="EUR">EUR</option></select></div>
                <div className="admin-field seller-edit-field-wide"><label>Подробное описание</label><textarea rows={4} value={editProductDraft.description} onChange={e => setEditProductDraft(d => ({...d, description:e.target.value}))} maxLength={5000} placeholder="Расскажи о товаре, его особенностях и составе…"/></div>
                <div className="admin-field seller-edit-field-wide"><label>Способ выдачи</label><select value={editProductDraft.delivery_type} onChange={e => setEditProductDraft(d => ({...d, delivery_type:e.target.value as 'manual'|'automatic'}))}><option value="manual">Вручную</option><option value="automatic">Автоматически</option></select></div>
                {(editProductContext === 'admin-store' || (editProductContext === 'seller' && editProductDraft.delivery_type === 'manual' && editingProduct.product_type !== 'account_topup')) && <div className="admin-field seller-edit-field-wide"><label>{editProductContext === 'admin-store' ? 'Остаток NEXUS Official, шт.' : 'Доступный остаток, шт.'}</label><input type="number" min="0" max="100000" step="1" value={editProductDraft.stock_quantity} onChange={e=>setEditProductDraft(d=>({...d,stock_quantity:e.target.value}))}/><small className="muted">Поставь 0, чтобы временно отметить товар как отсутствующий. Изменение остатка сохраняется отдельно и не требует повторной модерации.</small></div>}
              </div>
            </div>
            <div className="seller-edit-form-section">
              <div className="seller-edit-section-title"><b>Фотография товара</b><span>Одна обложка · до 5 МБ</span></div>
              <div className="seller-edit-cover-row">
                <div className="seller-edit-cover-preview">
                  {editCoverDataUrl ? <img src={editCoverDataUrl} alt="Новая обложка"/> : (!editCoverRemove && editingProduct.image_url ? <img src={imageSrc(editingProduct.image_url)} alt="Текущая обложка"/> : <div><ImagePlus size={22}/><span>Без обложки</span></div>)}
                </div>
                <div className="seller-edit-cover-actions">
                  <label className="seller-edit-secondary-button"><ImagePlus size={15}/>{editCoverDataUrl || editingProduct.image_url ? 'Выбрать другое фото' : 'Добавить фото'}<input type="file" accept="image/png,image/jpeg,image/webp,.jpg,.jpeg,.png,.webp" disabled={editProductSaving} onChange={async e => { const input = e.currentTarget; const file = input.files?.[0]; input.value = ''; if (!file) return; setEditCoverError(''); try { const dataUrl = await readImageDataUrl(file); setEditCoverDataUrl(dataUrl); setEditCoverRemove(false); } catch(error) { setEditCoverError((error as Error).message || 'Не удалось прочитать фотографию.'); } }}/></label>
                  {(editCoverDataUrl || (editingProduct.image_url && !editCoverRemove)) && <button type="button" className="seller-edit-quiet-button" disabled={editProductSaving} onClick={() => { setEditCoverDataUrl(''); setEditCoverRemove(true); setEditCoverError(''); }}><ImageOff size={14}/>Убрать фото</button>}
                  {editCoverRemove && <button type="button" className="seller-edit-quiet-button" disabled={editProductSaving} onClick={() => { setEditCoverRemove(false); setEditCoverError(''); }}>Оставить текущую обложку</button>}
                  {editCoverDataUrl && <><small className="seller-edit-cover-ready">Фото выбрано. Нажми отдельную кнопку ниже, чтобы сохранить его сразу.</small><button type="button" className="seller-edit-save seller-edit-cover-save" disabled={editProductSaving} onClick={() => void saveEditedProductCover()}>{editProductSaving ? 'Сохраняем фото…' : 'Сохранить фотографию'}</button></>}
                  {editCoverRemove && <button type="button" className="seller-edit-save seller-edit-cover-save" disabled={editProductSaving} onClick={() => void saveEditedProductCover()}>{editProductSaving ? 'Удаляем фото…' : 'Подтвердить удаление фото'}</button>}
                  {editCoverError && <div className="seller-edit-cover-error" role="alert">{editCoverError}</div>}
                  <small>JPG, PNG или WEBP. До 5 МБ. Фото можно сохранить отдельно, не закрывая форму редактирования.</small>
                </div>
              </div>
            </div>
            <div className="seller-edit-form-section">
              <div className="seller-edit-section-title"><b>Информация для покупателя</b><span>Все поля необязательные</span></div>
              <div className="seller-edit-fields-grid">
                <div className="admin-field"><label>Условия покупки</label><textarea rows={3} maxLength={5000} value={editProductDraft.purchase_conditions} onChange={e => setEditProductDraft(d => ({...d, purchase_conditions:e.target.value}))} placeholder="Что важно знать перед покупкой?"/></div>
                <div className="admin-field"><label>Способ получения товара</label><textarea rows={3} maxLength={3000} value={editProductDraft.delivery_method_details} onChange={e => setEditProductDraft(d => ({...d, delivery_method_details:e.target.value}))} placeholder="Как покупатель получит товар?"/></div>
                <div className="admin-field"><label>Сроки выполнения заказа</label><textarea rows={3} maxLength={2000} value={editProductDraft.fulfillment_time} onChange={e => setEditProductDraft(d => ({...d, fulfillment_time:e.target.value}))} placeholder="Например, 15–30 минут"/></div>
                <div className="admin-field"><label>Гарантии продавца</label><textarea rows={3} maxLength={3000} value={editProductDraft.seller_guarantees} onChange={e => setEditProductDraft(d => ({...d, seller_guarantees:e.target.value}))} placeholder="Какие гарантии ты предоставляешь?"/></div>
                <div className="admin-field"><label>Правила возврата</label><textarea rows={3} maxLength={3000} value={editProductDraft.return_policy} onChange={e => setEditProductDraft(d => ({...d, return_policy:e.target.value}))} placeholder="Условия возврата, если он предусмотрен"/></div>
                <div className="admin-field"><label>Дополнительные инструкции</label><textarea rows={3} maxLength={3000} value={editProductDraft.additional_instructions} onChange={e => setEditProductDraft(d => ({...d, additional_instructions:e.target.value}))} placeholder="Другие важные детали"/></div>
              </div>
            </div>
            <p className="seller-edit-moderation-note"><ShieldCheck size={15}/> {editProductContext === 'seller' ? 'После сохранения объявление отправится на повторную модерацию и будет скрыто из каталога до одобрения.' : 'Изменения применяются от имени модератора. Для товаров продавцов решение о публикации можно изменить отдельно в этой панели.'}</p>
          </div>
          <footer className="seller-edit-modal-footer">
            <button type="button" className="seller-edit-cancel" disabled={editProductSaving} onClick={() => setEditingProduct(null)}>Отмена</button>
            <button type="submit" className="seller-edit-save" disabled={editProductSaving}>{editProductSaving ? <><RefreshCw size={15} className="seller-edit-spinner"/>Сохраняем…</> : <><CheckCircle2 size={16}/>Сохранить изменения</>}</button>
          </footer>
        </form>
      </section>
    </div>}

    <footer className="bottom">
      {[
        ['shop', Sparkles, 'Магазин'], ['orders', Gamepad2, 'Мои сделки', 'Сделки'], ['messages', MessageCircle, 'Сообщения', 'Чаты'],
        ['seller', Store, 'Продавцу'], ['profile', UserRound, 'Профиль'], ['cart', ShoppingCart, 'Корзина'],
      ].map(([id, Icon, label, short]: any) => <button aria-label={label} className={tab === id || (tab === 'public-profile' && id === 'messages') ? 'selected' : ''} onClick={() => { setTab(id); if (id === 'shop') { setShopSection('home'); setSteamPanelOpen(false); } setPageMessage(''); }} key={id}><span className="nexus-nav-icon-wrap"><Icon size={19} />{id === 'messages' && productConversations.reduce((sum,c)=>sum+(c.unread_count || 0),0)>0 && <i className="nexus-nav-unread">{productConversations.reduce((sum,c)=>sum+(c.unread_count || 0),0)>99?'99+':productConversations.reduce((sum,c)=>sum+(c.unread_count || 0),0)}</i>}</span><span data-short={short}>{label}</span></button>)}
      {isAdmin && <button className={tab === 'admin' ? 'selected' : ''} onClick={() => { setTab('admin'); setPageMessage(''); }}><ShieldCheck size={19} /><span>Модерация</span></button>}
    </footer>
  </main>;
}
