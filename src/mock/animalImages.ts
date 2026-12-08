export interface ProtectedAnimal {
  name: string
  level: string
  reserve: string
  photo: string
  license: string
  author: string
}

// 山东省国家重点保护野生动物（部分），图片取自维基共享资源。
export const PROTECTED_ANIMALS: ProtectedAnimal[] = [
  {
    name: '东方白鹳',
    level: '国家一级',
    reserve: '黄河三角洲国家级自然保护区',
    photo: '/images/nature-animals/oriental-stork.jpg',
    license: 'CC BY 4.0',
    author: 'Se Lena',
  },
  {
    name: '丹顶鹤',
    level: '国家一级',
    reserve: '黄河三角洲国家级自然保护区',
    photo: '/images/nature-animals/red-crowned-crane.jpg',
    license: 'CC BY-SA 4.0',
    author: 'Musicaline',
  },
  {
    name: '斑海豹',
    level: '国家一级',
    reserve: '长岛国家级自然保护区',
    photo: '/images/nature-animals/spotted-seal.jpg',
    license: 'CC0',
    author: 'Александр Чегодаев',
  },
  {
    name: '中华秋沙鸭',
    level: '国家一级',
    reserve: '南四湖省级自然保护区',
    photo: '/images/nature-animals/scaly-sided-merganser.jpg',
    license: 'CC BY-SA 3.0',
    author: 'DickDaniels',
  },
  {
    name: '大天鹅',
    level: '国家二级',
    reserve: '荣成大天鹅国家级自然保护区',
    photo: '/images/nature-animals/whooper-swan.jpg',
    license: 'CC BY-SA 4.0',
    author: 'Charles J. Sharp',
  },
  {
    name: '黄嘴白鹭',
    level: '国家一级',
    reserve: '长岛国家级自然保护区',
    photo: '/images/nature-animals/chinese-egret.jpg',
    license: 'CC BY 4.0',
    author: 'Ian Dugdale',
  },
  {
    name: '黑嘴鸥',
    level: '国家一级',
    reserve: '黄河三角洲国家级自然保护区',
    photo: '/images/nature-animals/saunderss-gull.jpg',
    license: 'CC BY 4.0',
    author: 'Kim, Hyun-tae',
  },
  {
    name: '灰鹤',
    level: '国家二级',
    reserve: '荣成大天鹅国家级自然保护区',
    photo: '/images/nature-animals/common-crane.jpg',
    license: 'CC BY-SA 3.0',
    author: 'Dina L',
  },
  {
    name: '白鹭',
    level: '国家三有',
    reserve: '东阿黄河国家湿地公园',
    photo: '/images/nature-animals/little-egret.jpg',
    license: 'CC BY-SA 4.0',
    author: 'Laitche',
  },
]
