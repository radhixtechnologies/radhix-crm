export async function runBulkSettled(ids, handler) {
  const results = await Promise.allSettled(ids.map((id) => handler(id)));
  const succeededIds = [];
  const failedIds = [];
  let firstErrorMessage = '';

  results.forEach((result, idx) => {
    const id = ids[idx];
    if (result.status === 'fulfilled') {
      succeededIds.push(id);
    } else {
      failedIds.push(id);
      if (!firstErrorMessage) {
        firstErrorMessage =
          result.reason?.response?.data?.message ||
          result.reason?.message ||
          '';
      }
    }
  });

  return { succeededIds, failedIds, firstErrorMessage };
}
