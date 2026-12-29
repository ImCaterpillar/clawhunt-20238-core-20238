// Simulated backend transport with controllable latency.
// In production this wraps wx.request; here the transport is injectable so tests
// can deterministically reproduce out-of-order network responses.
const DATASETS = {
  all: [
    { id: 'A1', title: '机械键盘', status: 'pending', amount: 299, qty: 1 },
    { id: 'A2', title: '降噪耳机', status: 'done', amount: 1299, qty: 1 },
    { id: 'A3', title: '显示器支架', status: 'pending', amount: 199, qty: 2 },
    { id: 'A4', title: 'Type-C 扩展坞', status: 'done', amount: 349, qty: 1 }
  ],
  pending: [
    { id: 'A1', title: '机械键盘', status: 'pending', amount: 299, qty: 1 },
    { id: 'A3', title: '显示器支架', status: 'pending', amount: 199, qty: 2 }
  ],
  done: [
    { id: 'A2', title: '降噪耳机', status: 'done', amount: 1299, qty: 1 },
    { id: 'A4', title: 'Type-C 扩展坞', status: 'done', amount: 349, qty: 1 }
  ]
};

function createApi(latencyPlan) {
  // latencyPlan: function(tab, callIndex) => ms delay
  let seq = 0;
  return {
    fetchOrders(tab) {
      const idx = seq++;
      const delay = latencyPlan ? latencyPlan(tab, idx) : 10;
      return new Promise((resolve) => {
        setTimeout(() => {
          resolve({
            tab,
            serverVersion: 7,
            items: JSON.parse(JSON.stringify(DATASETS[tab] || DATASETS.all))
          });
        }, delay);
      });
    }
  };
}

module.exports = { createApi, DATASETS };
