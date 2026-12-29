// Pure view-model helpers shared by the orders page.
function computeStats(list) {
  let pendingCount = 0;
  let totalAmount = 0;
  for (const item of list) {
    if (item.status === 'pending') pendingCount += 1;
    totalAmount += item.amount * item.qty;
  }
  return { count: list.length, pendingCount, totalAmount };
}

function formatOrders(list) {
  return list.map((item) => ({
    id: item.id,
    title: item.title,
    statusText: item.status === 'pending' ? '待付款' : '已完成',
    totalText: '¥' + (item.amount * item.qty).toFixed(2)
  }));
}

module.exports = { computeStats, formatOrders };
