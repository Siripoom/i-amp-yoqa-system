const parseClassTimeRange = (start, end) => {
  const startTime = new Date(start);
  const endTime = new Date(end);
  if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime())) {
    return { error: "INVALID_CLASS_TIME", message: "start_time and end_time must be valid dates" };
  }
  if (endTime <= startTime) {
    return { error: "CLASS_END_BEFORE_START", message: "end_time must be after start_time" };
  }
  return { start_time: startTime, end_time: endTime };
};

const respondInvalidTimeRange = (res, range) =>
  res.status(400).json({ code: range.error, message: range.message });

module.exports = { parseClassTimeRange, respondInvalidTimeRange };
