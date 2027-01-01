// Publieke client voor het adminpaneel.
//
// De anon-sleutel is bewust publiek: alle beveiliging zit in Row-Level Security
// op de database. Een bezoeker zonder beheerdersaccount ziet met deze sleutel
// dus niets van de tickets. De service-role-sleutel hoort hier NOOIT.
import { createClient } from '@supabase/supabase-js';

import { SUPABASE_URL, SUPABASE_ANON } from './supabase-adres';

export { SUPABASE_URL, SUPABASE_ANON };

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON);
