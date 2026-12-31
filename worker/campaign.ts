// bookings.campaign comes with migration 0014, which is applied by hand (see DEPLOY.md). Until then bookings must
// still be saved and the Console must still open, just without the campaign name.
let ready = false;

export async function hasCampaign(env: { DB: D1Database }): Promise<boolean> {
  if (!ready) ready = await env.DB.prepare('SELECT campaign FROM bookings LIMIT 1').all().then(() => true, () => false);
  return ready;
}

/** Statement that adds the campaign to a booking inserted in the same batch; none when there is nothing to save. */
export async function campaignStmts(env: { DB: D1Database }, bookingId: string, campaign: string | null): Promise<D1PreparedStatement[]> {
  if (!campaign || !await hasCampaign(env)) return [];
  return [env.DB.prepare('UPDATE bookings SET campaign = ?2 WHERE id = ?1').bind(bookingId, campaign)];
}
