import { supabase } from '../supabase';
import { criarChatDemo } from './api-chat-demo';
import { criarChatSupabase } from './api-chat-supabase';
import type { ChatApi } from './tipos';

export const chatApi: ChatApi = supabase ? criarChatSupabase(supabase) : criarChatDemo();
