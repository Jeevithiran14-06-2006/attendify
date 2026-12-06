const MYSQL_ERRORS = {
  ER_DUP_ENTRY: [409, 'A record with the same unique value already exists'],
  ER_ROW_IS_REFERENCED_2: [409, 'Cannot delete: other records still use this item'],
  ER_NO_REFERENCED_ROW_2: [400, 'A selected related record does not exist'],
};

// eslint-disable-next-line no-unused-vars
module.exports = (error, req, res, next) => {
  const [status, message] = MYSQL_ERRORS[error.code] || [error.status || 500, error.message];
  if (status >= 500) console.error(error);
  res.status(status).json({
    message: status >= 500 ? 'Something went wrong on the server' : message,
    errors: error.errors,
  });
};
