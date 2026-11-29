import { supabase, MASTER_EMAIL } from './supabase'

export async function login(password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email: MASTER_EMAIL, password })
  if (error) throw new Error('Неверный пароль')
}
export const logout = () => supabase.auth.signOut()

export async function changePassword(password: string) {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw new Error(error.message)
}
