export const DASGAL_DAALGAVAR = [
  {
    id: 1,
    modeId: 'lan-basic',
    title: 'Дасгал 1: Үндсэн LAN сүлжээ байгуулах',
    goal: '2 PC болон 1 Switch байршуулж, Straight-through кабелиар холбон дотоод сүлжээ үүсгэнэ.',
    arOptions: {
      title: 'Дасгал 1: Үндсэн LAN сүлжээ',
      deviceFilterKeys: ['m_pc', 'm_switch'],
      defaultCableType: 'straight',
      labelMode: 'type-sequence',
      taskBar: {
        title: 'Дасгал 1: LAN task',
        steps: [
          {
            label: 'PC_1, PC_2, Switch_1 байршуул',
            doneWhen: {
              deviceCounts: { m_pc: 2, m_switch: 1 },
            },
          },
          {
            label: 'Straight-through кабель сонго',
            doneWhen: {
              selectedCableType: 'straight',
            },
          },
          {
            label: 'PC_1 -> Switch_1 холбо',
            doneWhen: {
              linkBetweenLabels: ['PC_1', 'Switch_1'],
              cableType: 'straight',
              validLink: true,
            },
          },
          {
            label: 'PC_2 -> Switch_1 холбо',
            doneWhen: {
              linkBetweenLabels: ['PC_2', 'Switch_1'],
              cableType: 'straight',
              validLink: true,
            },
          },
          {
            label: 'PC_1, PC_2, Switch_1 status Online болго',
            doneWhen: {
              deviceStatuses: {
                labels: ['PC_1', 'PC_2', 'Switch_1'],
                status: 'Online',
              },
            },
          },
        ],
        deviceTarget: 3,
        linkTarget: 2,
      },
    },
    steps: [
      'Place Selected товчоор PC_1, PC_2, Switch_1 гэсэн 3 моделыг AR орчинд байршуулна.',
      'UI цэснээс Straight-through кабель сонгоно.',
      'PC_1-ийн FastEthernet портоос Switch_1-ийн дурын FastEthernet порт руу холбоно.',
      'PC_2-ийг мөн Straight-through кабелиар Switch_1-тэй холбоно.',
      'Төхөөрөмж бүрийн configuration хэсгээс status-ийг Online болгоно.',
    ],
    result: 'PC_1 болон PC_2 нэг switch-ээр холбогдсон, бүх төхөөрөмж Online болсон үндсэн LAN topology үүссэн байна.',
  },
  {
    id: 2,
    title: 'Дасгал 2: Сүлжээний холболт үүсгэх',
    goal: 'Router, switch, PC, server, firewall төхөөрөмжүүдийг зөв cable-аар холбоно.',
    steps: [
      'Туршилт хэсгийг нээж төхөөрөмжүүдийг орчин дээр байршуулна.',
      'Cable mode сонгож төхөөрөмжүүдийг хооронд нь холбоно.',
      'Straight-through, cross-over, serial cable-ийн зөв сонголтыг шалгана.',
    ],
    result: 'Зөв topology үүсгэж, буруу cable сонгосон үед засаж чадсан байна.',
  },
  {
    id: 3,
    title: 'Дасгал 3: Protocol тайлбарлах',
    goal: 'TCP/IP, DNS, DHCP, HTTP/HTTPS, ICMP protocol-уудын хэрэглээг жишээгээр тайлбарлана.',
    steps: [
      'Protocols товчийг нээж protocol бүрийн мэдээллийг уншина.',
      'Protocol бүр ямар төхөөрөмж дээр ашиглагдахыг тэмдэглэнэ.',
      'Нэг web хандалтын явцад DNS, DHCP, HTTP/HTTPS хэрхэн оролцохыг тайлбарлана.',
    ],
    result: 'Protocol бүрийн үүрэг болон хэрэглэгдэх төхөөрөмжийг ялгаж чадсан байна.',
  },
];

export function getDasgalAROptions(modeId) {
  return DASGAL_DAALGAVAR.find((dasgal) => dasgal.modeId === modeId)?.arOptions ?? {};
}

function injectDasgalStyles() {
  if (document.getElementById('dasgal-styles')) return;

  const style = document.createElement('style');
  style.id = 'dasgal-styles';
  style.textContent = `
    .dasgal-list {
      display: grid;
      gap: 12px;
    }

    .dasgal-card {
      display: grid;
      grid-template-columns: 36px minmax(0, 1fr);
      gap: 12px;
      padding: 12px;
      border: 1px solid rgba(0,245,255,0.2);
      border-radius: 6px;
      background: rgba(255,255,255,0.04);
    }

    .dasgal-card-action {
      cursor: pointer;
    }

    .dasgal-number {
      width: 32px;
      height: 32px;
      display: grid;
      place-items: center;
      border-radius: 50%;
      background: rgba(255,107,53,0.18);
      color: var(--orange);
      font-weight: 800;
    }

    .dasgal-content h4 {
      color: #f3fdff;
      font-size: 0.82rem;
      line-height: 1.35;
      margin-bottom: 6px;
    }

    .dasgal-content ol {
      margin: 8px 0 8px 18px;
      color: rgba(255,255,255,0.72);
      font-size: 0.7rem;
      line-height: 1.6;
    }

    .dasgal-result {
      color: rgba(0,245,255,0.78) !important;
    }

    .dasgal-start {
      margin-top: 8px;
      padding: 10px 12px;
      border: 1px solid rgba(255,107,53,0.64);
      border-radius: 6px;
      background: rgba(255,107,53,0.12);
      color: var(--orange);
      font-family: 'Share Tech Mono', monospace;
      font-size: 0.7rem;
      font-weight: 800;
      cursor: pointer;
    }

    .dasgal-start:hover {
      background: rgba(255,107,53,0.2);
    }
  `;
  document.head.appendChild(style);
}

export function renderDasgalDaalgavar(containerId = 'dasgal-list', handlers = {}) {
  const container = document.getElementById(containerId);
  if (!container) return;

  injectDasgalStyles();

  const heading = container.parentElement?.querySelector('h3');
  if (heading && heading.nextElementSibling !== container) {
    heading.after(container);
  }

  container.parentElement?.querySelectorAll(':scope > p').forEach((placeholder) => {
    placeholder.remove();
  });

  container.innerHTML = DASGAL_DAALGAVAR.map((dasgal) => `
    <article class="dasgal-card${dasgal.modeId ? ' dasgal-card-action' : ''}" ${dasgal.modeId ? `data-dasgal-mode="${dasgal.modeId}"` : ''}>
      <div class="dasgal-number">${dasgal.id}</div>
      <div class="dasgal-content">
        <h4>${dasgal.title}</h4>
        <p><b>Зорилго:</b> ${dasgal.goal}</p>
        <ol>
          ${dasgal.steps.map((step) => `<li>${step}</li>`).join('')}
        </ol>
        <p class="dasgal-result"><b>Үр дүн:</b> ${dasgal.result}</p>
        ${dasgal.modeId ? '<button type="button" class="dasgal-start">AR дээр эхлүүлэх</button>' : ''}
      </div>
    </article>
  `).join('');

  container.querySelectorAll('.dasgal-card[data-dasgal-mode]').forEach((card) => {
    card.addEventListener('click', () => {
      handlers.onStartAR?.(getDasgalAROptions(card.dataset.dasgalMode));
    });
  });
}
