/** Greeting keyed to local time: small, but it makes the app feel present. */
function greetingFor(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 5) return 'Still up';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/** By their whole name. An office often shares one account, and "Good morning, Placement" is nobody. Until the account is here the page came from the server, whose clock is not theirs. */
export const greetFully = (name: string | undefined): string => (name ? `${greetingFor()}, ${name}` : 'Hello');

export const greet = (name: string | undefined): string => greetFully(name?.split(' ')[0]);
