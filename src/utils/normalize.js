const normalizeText = (value) => {
    if (value === undefined || value === null) return "";
    return String(value).trim().replace(/\s+/g, " ");
};

const normalizeKey = (value) => normalizeText(value).toLowerCase();

const parseDate = (value) => {
    if (!value) return null;

    // CSV dates in the supplied assessment are ISO-like YYYY-MM-DD.
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
};

const parseNumber = (value) => {
    if (value === undefined || value === null || value === "") return 0;
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
};

module.exports = { normalizeText, normalizeKey, parseDate, parseNumber };
