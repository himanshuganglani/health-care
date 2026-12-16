"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.findPatientsByIdOrName = findPatientsByIdOrName;
function findPatientsByIdOrName(patients, query) {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery)
        return [];
    const idMatch = patients.find(patient => patient.id.toLowerCase() === normalizedQuery);
    if (idMatch)
        return [idMatch];
    return patients.filter(patient => patient.name.trim().toLowerCase() === normalizedQuery);
}
