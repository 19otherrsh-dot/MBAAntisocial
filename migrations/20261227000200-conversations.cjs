/** Every pair of people who have written to each other gets a summary: the last message, and how many each has not read. Worked out inside the database. */
module.exports = {
  async up(db) {
    await db.collection('conversations').createIndex({ pair: 1 }, { unique: true });
    await db.collection('messages').aggregate([
      { $addFields: { from: { $toString: '$sender' }, to: { $toString: '$receiver' } } },
      { $addFields: { pair: { $cond: [{ $lt: ['$from', '$to'] }, { $concat: ['$from', ':', '$to'] }, { $concat: ['$to', ':', '$from'] }] } } },
      { $sort: { createdAt: 1 } },
      {
        $group: {
          _id: '$pair',
          last: { $last: { from: '$sender', content: { $substrCP: ['$content', 0, 200] }, at: '$createdAt' } },
          waiting: { $push: { $cond: [{ $eq: ['$read', false] }, '$to', '$$REMOVE'] } },
        },
      },
      { $addFields: { ids: { $split: ['$_id', ':'] } } },
      {
        $project: {
          _id: 0, pair: '$_id', last: 1, people: { $map: { input: '$ids', as: 'id', in: { $toObjectId: '$$id' } } },
          unread: { $arrayToObject: { $map: { input: '$ids', as: 'id', in: { k: '$$id', v: { $size: { $filter: { input: '$waiting', as: 'w', cond: { $eq: ['$$w', '$$id'] } } } } } } } },
        },
      },
      { $merge: { into: 'conversations', on: 'pair', whenMatched: 'keepExisting' } },
    ], { allowDiskUse: true }).toArray();
  },
  async down(db) {
    await db.collection('conversations').drop().catch(() => {});
  },
};
