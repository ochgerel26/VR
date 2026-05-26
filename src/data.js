// ── DEVICE_INFO — object keyed by modelLoader property name ──
// main.js дотор root.userData.key = 'm_router' гэж тохируулсантай таарна
export const DEVICE_INFO = {
  m_router: {
    id: 'router',
    icon: '🌐',
    name: 'ROUTER',
    type: 'Core Network Device',
    color: '#00f5ff',
    mediaType: 'video',
    mediaSrc: 'https://www.youtube.com/embed/AkxqkoxErRk?rel=0',
    info: [
      'Ялгаатай сүлжээ хооронд пакет дамжуулдаг',
      'Routing Table ашиглан оновчтой зам сонгодог',
      'OSI загварын 3-р давхаргад ажилладаг',
      'NAT, DHCP үүрэг гүйцэтгэдэг',
      'WAN болон LAN-г холбодог гол цэг',
      'Статик болон динамик чиглүүлэлт дэмждэг',
    ],
  },

  m_switch: {
    id: 'switch',
    icon: '🔀',
    name: 'SWITCH',
    type: 'Layer 2 Switch',
    color: '#00ff88',
    mediaType: 'video',
    mediaSrc: 'https://www.youtube.com/embed/H7-NR3Q3BeI?rel=0',
    info: [
      'Дотоод сүлжээнд frame дамжуулдаг',
      'MAC address learning хийдэг',
      'VLAN segmentation боломжтой',
      'Full-duplex холболт дэмждэг',
      'OSI 2-р давхаргад ажилладаг',
      'CAM table ашиглан шуурхай дамжуулдаг',
    ],
  },

  m_server: {
    id: 'server',
    icon: '🖥',
    name: 'SERVER',
    type: 'Application Server',
    color: '#ff6b35',
    mediaType: 'audio',
    mediaSrc: null,
    info: [
      'DHCP/DNS/Web үйлчилгээ үзүүлдэг',
      'Client-Server моделийн дагуу ажилладаг',
      'HTTP, FTP, SMTP протоколуудыг дэмждэг',
      '24/7 тасралтгүй ажиллах чадвартай',
      'Өгөгдөл хадгалах, боловсруулах үүрэгтэй',
      'Rack-mounted эсвэл tower хэлбэртэй байдаг',
    ],
  },

  m_pc: {
    id: 'pc',
    icon: '💻',
    name: 'PC / CLIENT',
    type: 'End User Device',
    color: '#ffd700',
    mediaType: 'text',
    mediaSrc: null,
    info: [
      'Сүлжээний эцсийн хэрэглэгчийн төхөөрөмж',
      'IP хаяг авч сүлжээнд нэгддэг',
      'TCP/IP стекийг бүрэн ашигладаг',
      'DNS серверээс домэйн нэрийг олдог',
      'HTTP/HTTPS ашиглан вэб хандалт хийдэг',
      'OSI загварын бүх давхаргыг ашигладаг',
    ],
  },

  m_mouse: {
    id: 'mouse',
    icon: '🖱',
    name: 'MOUSE',
    type: 'Peripheral Device',
    color: '#a855f7',
    mediaType: 'text',
    mediaSrc: null,
    info: [
      'Хэрэглэгчийн оролтын төхөөрөмж',
      'USB эсвэл Bluetooth холболттой',
      'Курсорын хөдөлгөөнийг удирддаг',
      'Компьютерт дохио дамжуулдаг',
      'Optical эсвэл Laser мэдрэгч ашигладаг',
      'DPI тохиргоогоор мэдрэмжийг өөрчилдөг',
    ],
  },

  m_firewall: {
    id: 'firewall',
    icon: '�',
    name: 'FIREWALL',
    type: 'Security Device',
    color: '#ff4757',

    mediaType: 'video',
    mediaSrc: 'https://www.youtube.com/embed/9GZlVOafYTg?si=jUQE0j7zALW97ePd',
    info: [
      'Сүлжээний аюулгүй байдлыг хангадаг',
      'ACL дүрмийн дагуу урсгалыг шүүдэг',
      'Stateful packet inspection ажиллуулдаг',
      'OSI 3-4-р давхаргад хамгаалалт үзүүлдэг',
      'DoS/DDoS халдлагаас хамгаалдаг',
      'IDS/IPS системтэй хамтран ажилладаг',
    ],
  },

};

// ── Protocols Information ─────────────────────────────────────
export const PROTOCOLS = {
  'tcp-ip': {
    name: 'TCP/IP',
    icon: '📡',
    osiBriefing: 'Layer 3-4 (Network + Transport)',
    description: 'TCP/IP бүлэг протоколууд интернет коммуникейшнийн үндэс болдог. TCP нь найдвартай дамжуулалт, IP нь маршрутчилэлтийг хариуцдаг.',
    details: [
      'TCP - найдвартай хаалттай холболт',
      'UDP - хурдан гадаад холболт',
      'IP - маршрутчилэлт үүрэг',
      'Port дугаараар үйлчилгээ ялгадаг',
      'Checksum-аар алдаа шалгадаг',
    ],
    devices: ['router', 'switch', 'server', 'pc', 'firewall'],
    color: '#00f5ff',
  },
  'dns': {
    name: 'DNS',
    icon: '🔤',
    osiBriefing: 'Layer 7 (Application)',
    description: 'Domain Name System нь домэйн нэрийг IP хаягт хөрвүүлдэг. Интернетийн "үеэлийн номын" үүрэг гүйцэтгэдэг.',
    details: [
      'Домэйн нэрийг IP хаягт орчуулдаг',
      'Recursive querying ашигладаг',
      'Caching-ээр хүлээлтийг багасгадаг',
      'UDP эсвэл TCP ашигладаг',
      'Port 53 ашигладаг',
    ],
    devices: ['server', 'pc', 'router'],
    color: '#00ff88',
  },
  'dhcp': {
    name: 'DHCP',
    icon: '🔌',
    osiBriefing: 'Layer 7 (Application)',
    description: 'Dynamic Host Configuration Protocol нь IP хаяг, нэт маск, шлюз автоматаар олгодог.',
    details: [
      'Динамик IP олголт',
      'DISCOVER → OFFER → REQUEST → ACK',
      'Lease time ашигладаг',
      'Эмээлийн төхөөрөмжийн IP сонгодог',
      'Port 67/68 ашигладаг',
    ],
    devices: ['server', 'router', 'pc', 'switch'],
    color: '#ffd700',
  },
  'http-https': {
    name: 'HTTP/HTTPS',
    icon: '🌐',
    osiBriefing: 'Layer 7 (Application)',
    description: 'HyperText Transfer Protocol нь вэб контент дамжуулдаг. HTTPS нь SSL/TLS шифрлэлтүүтэй.',
    details: [
      'HTTP - хамгаалалтгүй вэб протокол',
      'HTTPS - SSL/TLS-ээр шифрлэсэн',
      'Port 80 (HTTP), 443 (HTTPS)',
      'Request-Response загварыг ашигладаг',
      'Stateless протокол',
    ],
    devices: ['server', 'pc', 'router'],
    color: '#ff6b35',
  },
  'icmp': {
    name: 'ICMP',
    icon: '📍',
    osiBriefing: 'Layer 3 (Network)',
    description: 'Internet Control Message Protocol нь диагностик болон хибт мэдэгдэл дамжуулдаг.',
    details: [
      'Ping ашигладаг ICMP',
      'Traceroute сүлжээ найлга сэргээдэг',
      'Алдаа мэдэгдэл дамжуулдаг',
      'IP дээр шууд ажилладаг',
      'Статусын мэдээлэл үүргээс гүйцэтгэдэг',
    ],
    devices: ['router', 'pc', 'firewall', 'switch'],
    color: '#a855f7',
  },
};

// ── Cable Information ─────────────────────────────────────────
export const CABLES = {
  'cat6a': {
    name: 'CAT6A Ethernet',
    icon: '🔌',
    type: 'Twisted Pair',
    maxSpeed: '10 Gbps',
    maxLength: '55m',
    purpose: 'Дотоод сүлжээний өндөр хурдны холболт',
    description: 'CAT6A кабель 10 Gigabit-г дэмждэг, өндөр давтамжтай орчинд ашигладаг.',
    color: '#0066ff',
  },
  'cat5e': {
    name: 'CAT5E Ethernet',
    icon: '🔌',
    type: 'Twisted Pair',
    maxSpeed: '1 Gbps',
    maxLength: '100m',
    purpose: 'Стандарт сүлжээний холболт',
    description: 'CAT5E кабель 1 Gigabit дэмждэг, хамгийн түгээмэл сүлжээний кабель.',
    color: '#0088ff',
  },
  'fiber': {
    name: 'Fiber Optic',
    icon: '💡',
    type: 'Optical',
    maxSpeed: '100+ Gbps',
    maxLength: '2km+',
    purpose: 'Урт зайн өндөр хурдны холболт',
    description: 'Оптик кабель электромагнитийн хөндлөнөөс чөлөөтэй хамгийн хүчирхэг.',
    color: '#ff9900',
  },
  'usb': {
    name: 'USB',
    icon: '🔗',
    type: 'Serial',
    maxSpeed: '480 Mbps',
    maxLength: '5m',
    purpose: 'Төхөөрөмжийн холболт',
    description: 'USB кабель эмээлийн төхөөрөмж, хулгана сум төхөөрөмжид ашигладаг.',
    color: '#666666',
  },
  'power': {
    name: 'Power Cable',
    icon: '⚡',
    type: 'AC/DC',
    maxSpeed: 'N/A',
    maxLength: 'Хувьсах',
    purpose: 'Цахилгаан эх үүсвэр',
    description: 'Цахилгаан кабель төхөөрөмжид цахилгаан нийлүүлдэг.',
    color: '#ff3333',
  },
};

// ── Device Ports ──────────────────────────────────────────────
export const DEVICE_PORTS = {
  'router': {
    ports: [
      { id: 'wan', label: 'WAN', type: 'Ethernet', cable: 'cat5e', description: 'ISP-д холбогдох WAN порт' },
      { id: 'lan1', label: 'LAN 1', type: 'Ethernet', cable: 'cat5e', description: 'Дотоод сүлжээний порт' },
      { id: 'lan2', label: 'LAN 2', type: 'Ethernet', cable: 'cat5e', description: 'Дотоод сүлжээний порт' },
      { id: 'power', label: 'Power', type: 'AC', cable: 'power', description: 'Цахилгаан эх үүсвэр' },
    ],
  },
  'switch': {
    ports: [
      { id: 'port1', label: 'Port 1', type: 'Ethernet', cable: 'cat6a', description: 'Сүлжээний холболтын 1-р порт' },
      { id: 'port2', label: 'Port 2', type: 'Ethernet', cable: 'cat6a', description: 'Сүлжээний холболтын 2-р порт' },
      { id: 'port3', label: 'Port 3', type: 'Ethernet', cable: 'cat6a', description: 'Сүлжээний холболтын 3-р порт' },
      { id: 'uplink', label: 'Uplink', type: 'Ethernet', cable: 'cat6a', description: 'Router эсвэл өндөр давхар сүлжээнд холбох' },
      { id: 'power', label: 'Power', type: 'AC', cable: 'power', description: 'Цахилгаан эх үүсвэр' },
    ],
  },
  'server': {
    ports: [
      { id: 'eth1', label: 'Ethernet 1', type: 'Ethernet', cable: 'cat6a', description: 'Сүлжээний холболт' },
      { id: 'eth2', label: 'Ethernet 2', type: 'Ethernet', cable: 'cat6a', description: 'Резервын холболт' },
      { id: 'ipmi', label: 'IPMI', type: 'Ethernet', cable: 'cat5e', description: 'Удирдлагын порт' },
      { id: 'power1', label: 'Power 1', type: 'AC', cable: 'power', description: 'Цахилгаан эх үүсвэр 1' },
      { id: 'power2', label: 'Power 2', type: 'AC', cable: 'power', description: 'Цахилгаан эх үүсвэр 2' },
    ],
  },
  'pc': {
    ports: [
      { id: 'eth', label: 'Ethernet', type: 'Ethernet', cable: 'cat5e', description: 'Сүлжээний холболт' },
      { id: 'usb1', label: 'USB 1', type: 'USB', cable: 'usb', description: 'Үндсэн USB порт' },
      { id: 'usb2', label: 'USB 2', type: 'USB', cable: 'usb', description: 'Хоёр дахь USB порт' },
      { id: 'power', label: 'Power', type: 'AC', cable: 'power', description: 'Цахилгаан эх үүсвэр' },
    ],
  },
  'firewall': {
    ports: [
      { id: 'wan', label: 'WAN', type: 'Ethernet', cable: 'cat6a', description: 'Гадаад сүлжээнээс ирэх' },
      { id: 'lan', label: 'LAN', type: 'Ethernet', cable: 'cat6a', description: 'Дотоод сүлжээ' },
      { id: 'mgmt', label: 'Management', type: 'Ethernet', cable: 'cat5e', description: 'Удирдлагын порт' },
      { id: 'power', label: 'Power', type: 'AC', cable: 'power', description: 'Цахилгаан эх үүсвэр' },
    ],
  },
};

// ── Topology links with cable info ─────────────────────────────
export const LINKS = [
  { from: 'router', to: 'firewall', cable: 'cat6a', length: 5.0 },
  { from: 'router', to: 'switch', cable: 'cat6a', length: 5.0 },
  { from: 'router', to: 'server', cable: 'cat6a', length: 5.0 },
  { from: 'switch', to: 'server', cable: 'cat6a', length: 5.0 },
  { from: 'switch', to: 'pc', cable: 'cat5e', length: 5.0 },
];
