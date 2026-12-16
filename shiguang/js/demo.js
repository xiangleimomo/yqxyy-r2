const created = n => `2026-01-${String(25 - n).padStart(2, '0')}T12:00:00.000Z`;
const photo = (id, width = 650) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=80`;
const base = { status: 'done', image_url: '', source_url: '', photo_path: null, local_photo: '', favorite: false };

// These are illustrative records, never imported into a signed-in account.
export const DEMO_ENTRIES = [
  { ...base, id: 'demo-1', kind: 'book', title: '小王子', creator: '安托万·德·圣-埃克苏佩里', experienced_on: '2025-12-21', rating: 5, notes: '所有的大人，都曾经是小孩。', image_url: 'https://covers.openlibrary.org/b/isbn/9780156012195-L.jpg?default=false', source_url: 'https://openlibrary.org/isbn/9780156012195', favorite: true, created_at: created(0) },
  { ...base, id: 'demo-2', kind: 'film', title: '寻子遇仙记', creator: '查理·卓别林 · 1921', experienced_on: '2025-12-14', rating: 5, notes: '笑着笑着，就有一点想哭。', image_url: 'https://upload.wikimedia.org/wikipedia/commons/b/b5/The_Kid_%281921%29_poster.jpg', source_url: 'https://commons.wikimedia.org/wiki/File:The_Kid_(1921)_poster.jpg', favorite: true, created_at: created(1) },
  { ...base, id: 'demo-3', kind: 'place', title: '山野来信', creator: '一次向山而行的旅途', experienced_on: '2025-11-02', rating: 5, notes: '走得慢一点，风景会多一点。', image_url: photo('photo-1469474968028-56623f02e42e'), favorite: true, created_at: created(2) },
  { ...base, id: 'demo-4', kind: 'book', title: '悉达多', creator: '赫尔曼·黑塞', experienced_on: '2025-10-18', rating: 4, notes: '去经历，去感受，去成为自己。', image_url: 'https://covers.openlibrary.org/b/isbn/9780142437186-L.jpg?default=false', source_url: 'https://openlibrary.org/isbn/9780142437186', created_at: created(3) },
  { ...base, id: 'demo-5', kind: 'place', title: '在海边，什么也不做', creator: '留给自己的一个下午', experienced_on: '2025-08-23', rating: 4, notes: '今天的浪，替我把烦恼带走了。', image_url: photo('photo-1473116763249-2faaef81ccda'), created_at: created(4) },
  { ...base, id: 'demo-6', kind: 'book', title: '瓦尔登湖', creator: '亨利·戴维·梭罗', experienced_on: '2025-08-09', rating: 4, notes: '认真地生活，也简单地生活。', image_url: 'https://covers.openlibrary.org/b/isbn/9780140390445-L.jpg?default=false', source_url: 'https://openlibrary.org/isbn/9780140390445', created_at: created(5) },
  { ...base, id: 'demo-7', kind: 'film', title: '大都会', creator: '弗里茨·朗 · 1927', experienced_on: '2025-07-06', rating: 4, notes: '近百年前，银幕上的未来。', image_url: 'https://upload.wikimedia.org/wikipedia/commons/4/42/Boris_Bilinski_-_Filmplakat_f%C3%BCr_Metropolis.jpg', source_url: 'https://commons.wikimedia.org/wiki/File:Boris_Bilinski_-_Filmplakat_f%C3%BCr_Metropolis.jpg', created_at: created(6) },
  { ...base, id: 'demo-8', kind: 'place', title: '把时间留在书店', creator: '城市里的小小避风港', experienced_on: '2025-06-15', rating: 5, notes: '偶然推开一扇门，遇见另一个世界。', image_url: photo('photo-1507842217343-583bb7270b66'), created_at: created(7) }
];
