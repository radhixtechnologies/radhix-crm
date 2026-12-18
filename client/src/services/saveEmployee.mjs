export async function saveEmployee(api, id, changes) {
  const path = '/employees/' + id;
  const result = await api.put(path, changes);
  if (!result.data?.success) throw new Error(result.data?.message || 'Employee update failed.');
  if (!Object.hasOwn(changes, 'name') && !Object.hasOwn(changes, 'email')) return result;

  let fresh;
  try {
    fresh = await api.get(path, { params: { verify: Date.now() } });
  } catch {
    throw new Error('Could not verify the saved profile. Reload the employee before trying again.');
  }
  const linked = fresh.data?.data?.user;
  if (!fresh.data?.success || !linked ||
      (changes.name !== undefined && linked.name !== changes.name.trim()) ||
      (changes.email !== undefined && linked.email !== changes.email.trim().toLowerCase())) {
    throw new Error('The server did not save the requested name or email. Check the linked login account and API version.');
  }
  return fresh;
}
