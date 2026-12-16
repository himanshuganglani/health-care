export function findPatientsByIdOrName<T extends { id: string; name: string }>(
  patients: readonly T[],
  query: string
): T[] {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return [];

  const idMatch = patients.find(patient => patient.id.toLowerCase() === normalizedQuery);
  if (idMatch) return [idMatch];

  return patients.filter(patient => patient.name.trim().toLowerCase() === normalizedQuery);
}
