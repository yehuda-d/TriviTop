// "Today" for daily limits is the Israel calendar date.
const TODAY_IL = "(now() AT TIME ZONE 'Asia/Jerusalem')::date";
const dateIL = (col) => `(${col} AT TIME ZONE 'Asia/Jerusalem')::date`;

module.exports = { TODAY_IL, dateIL };
