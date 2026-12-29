'use strict';

let counter = 0;

function nextRequestId(prefix = 'req') {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter.toString(36)}`;
}

module.exports = { nextRequestId };
