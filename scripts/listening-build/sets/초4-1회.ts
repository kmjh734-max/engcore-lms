/** 초4 듣기 1회 — 사람이 직접 쓴 회차 (2026-12-14 시안) */
import type { SetSpec } from "../spec.ts";

export const spec: SetSpec = {
  title: "초4 1회",
  gradeLevel: "elem4",
  speechSpeed: 0.75,
  folder: "초4 듣기",
  questions: [
    {
      order: 1,
      type: "낱말 듣고 그림 고르기",
      instruction: "다음을 듣고, 그림과 일치하는 낱말을 고르시오.",
      lines: [
        ["ANN", "Number one."],
        ["M", "bag"],
        ["ANN", "Number two."],
        ["M", "banana"],
        ["ANN", "Number three."],
        ["M", "bear"],
        ["ANN", "Number four."],
        ["M", "ball"],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 2,
      clue: "banana",
      explanation: "그림은 바나나이므로 banana(바나나)를 말한 ②가 답이다. bag은 가방, bear는 곰, ball은 공이다.",
      figure: {
        kind: "plain",
        scene:
          "One single ripe yellow BANANA lying on a plain white background, large and centered, simple cute line art for young children, " +
          "no other objects (no bag, no bear, no ball), no writing or letters anywhere.",
      },
      translation: [
        "① 가방",
        "② 바나나",
        "③ 곰",
        "④ 공",
      ].join("\n"),
    },
    {
      order: 2,
      type: "해당 낱말이 아닌 것",
      instruction: "다음을 듣고, 동물을 나타내는 낱말이 아닌 것을 고르시오.",
      lines: [
        ["ANN", "Number one."],
        ["W", "lion"],
        ["ANN", "Number two."],
        ["W", "monkey"],
        ["ANN", "Number three."],
        ["W", "rabbit"],
        ["ANN", "Number four."],
        ["W", "ruler"],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 4,
      clue: "ruler",
      explanation: "lion(사자), monkey(원숭이), rabbit(토끼)은 동물이고, ruler(자)는 동물이 아니다. 따라서 답은 ④이다.",
      translation: [
        "① 사자",
        "② 원숭이",
        "③ 토끼",
        "④ 자",
      ].join("\n"),
    },
    {
      order: 3,
      type: "내용에 알맞은 그림",
      instruction: "대화를 듣고, 내용에 가장 알맞은 그림을 고르시오.",
      lines: [
        ["M", "Sora, let's play soccer in the park."],
        ["W", "No. I don't like soccer."],
        ["M", "Then what do you want to do?"],
        ["W", "Let's ride bikes."],
        ["M", "Okay. Let's go!"],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 1,
      clue: "Let's ride bikes.",
      explanation:
        "남자아이가 축구를 하자고 했지만 여자아이는 축구를 좋아하지 않는다며 자전거를 타자고 했고, 남자아이가 좋다고 했다. 따라서 두 아이가 공원에서 자전거를 타는 ①이 답이다.",
      figure: {
        kind: "grid4",
        spots: [[0.05, 0.09], [0.55, 0.09], [0.05, 0.59], [0.55, 0.59]],
        scene:
          "Four small pictures in a 2x2 grid as four choices, simple cute line art for young children, no writing or letters anywhere. " +
          "Each picture shows the same two children, a boy and a girl, in a sunny park with trees. " +
          "① the boy and the girl are RIDING BICYCLES side by side on a park path. " +
          "② the boy and the girl are PLAYING SOCCER, kicking a soccer ball on the grass. " +
          "③ the boy and the girl are FLYING A KITE together on the grass. " +
          "④ the boy and the girl are SITTING ON A BENCH eating sandwiches.",
      },
      translation: [
        "M: 소라야, 공원에서 축구하자.",
        "W: 아니. 나는 축구를 좋아하지 않아.",
        "M: 그럼 뭐 하고 싶어?",
        "W: 자전거 타자.",
        "M: 좋아. 가자!",
      ].join("\n"),
    },
    {
      order: 4,
      type: "자연스러운 대화",
      instruction: "다음을 듣고, 두 사람의 대화가 자연스러운 것을 고르시오.",
      lines: [
        ["ANN", "Number one."],
        ["M", "How old are you?"],
        ["W", "I'm fine, thank you."],
        ["ANN", "Number two."],
        ["M", "What color is it?"],
        ["W", "It's a dog."],
        ["ANN", "Number three."],
        ["M", "Can you swim?"],
        ["W", "Yes, I can."],
        ["ANN", "Number four."],
        ["M", "Is this your cap?"],
        ["W", "It's under the bed."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 3,
      clue: "Can you swim?",
      explanation:
        "수영할 수 있는지 묻는 말에 할 수 있다고 답한 ③이 자연스럽다. ①은 나이를 묻는데 안부로 답했고, ②는 색깔을 묻는데 개라고 했으며, ④는 내 모자인지 묻는데 침대 밑에 있다고 해서 어색하다.",
      translation: [
        "① M: 너는 몇 살이니? / W: 잘 지내, 고마워.",
        "② M: 그것은 무슨 색이니? / W: 그것은 개야.",
        "③ M: 너는 수영할 수 있니? / W: 응, 할 수 있어.",
        "④ M: 이거 네 모자니? / W: 그것은 침대 밑에 있어.",
      ].join("\n"),
    },
    {
      order: 5,
      type: "하고 있는 일",
      instruction: "대화를 듣고, Jake가 지금 하고 있는 일을 고르시오.",
      lines: [
        ["W", "Jake, are you watching TV?"],
        ["M", "No, I'm not."],
        ["W", "What are you doing?"],
        ["M", "I'm drawing a picture of my cat."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 2,
      clue: "I'm drawing a picture of my cat.",
      explanation:
        "TV를 보고 있는지 묻자 Jake는 아니라고 하고, 자기 고양이를 그리고 있다고 했다. 따라서 고양이 그림을 그리는 ②가 답이다.",
      figure: {
        kind: "grid4",
        spots: [[0.05, 0.09], [0.55, 0.09], [0.05, 0.59], [0.55, 0.59]],
        scene:
          "Four small pictures in a 2x2 grid as four choices, simple cute line art for young children, no writing or letters anywhere. " +
          "Each picture shows the same boy at home, with a small cat nearby. " +
          "① the boy is sitting on a sofa WATCHING TV. " +
          "② the boy is sitting at a table DRAWING A PICTURE OF A CAT on paper with crayons, the real cat sitting next to the paper. " +
          "③ the boy is sitting on the floor READING A BOOK, the cat sleeping beside him. " +
          "④ the boy is PLAYING WITH THE CAT using a toy string; there is no paper and no book.",
      },
      translation: [
        "W: Jake, 너 TV 보고 있니?",
        "M: 아니, 안 보고 있어.",
        "W: 뭐 하고 있어?",
        "M: 우리 고양이를 그리고 있어.",
      ].join("\n"),
    },
    {
      order: 6,
      type: "무엇에 관한 대화",
      instruction: "대화를 듣고, 두 사람이 무엇에 관해 이야기하고 있는지 고르시오.",
      lines: [
        ["M", "Is it sunny outside, Yuna?"],
        ["W", "No, it's cloudy."],
        ["M", "Is it cold?"],
        ["W", "Yes. It's cold and windy."],
      ],
      choices: ["음식", "날씨", "동물", "운동"],
      answer: 2,
      clue: "Is it sunny outside, Yuna?",
      explanation:
        "밖이 화창한지, 추운지 묻고 흐리고 춥고 바람이 분다고 답했다. 두 사람은 날씨에 관해 이야기하고 있으므로 답은 ②이다.",
      translation: [
        "M: 유나야, 밖에 화창하니?",
        "W: 아니, 흐려.",
        "M: 추워?",
        "W: 응. 춥고 바람이 불어.",
      ].join("\n"),
    },
    {
      order: 7,
      type: "심정 그림",
      instruction: "대화를 듣고, Amy의 심정을 가장 잘 나타내는 그림을 고르시오.",
      lines: [
        ["M", "Amy, what's wrong?"],
        ["W", "I lost my new pencil case."],
        ["M", "Oh, that's too bad."],
        ["W", "I'm very sad."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 1,
      clue: "I'm very sad.",
      explanation:
        "Amy는 새 필통을 잃어버려서 무척 슬프다고 했다. 따라서 슬퍼서 우는 얼굴인 ①이 답이다.",
      figure: {
        kind: "grid4",
        spots: [[0.05, 0.09], [0.55, 0.09], [0.05, 0.59], [0.55, 0.59]],
        scene:
          "Four small pictures in a 2x2 grid as four choices, each showing the face and shoulders of the same girl, simple cute line art for young children, no writing or letters anywhere. " +
          "① the girl looks SAD, crying with tears on her cheeks and a down-turned mouth. " +
          "② the girl looks HAPPY with a big smile. " +
          "③ the girl looks ANGRY with frowning eyebrows and a red face. " +
          "④ the girl looks SURPRISED with wide eyes and an open round mouth.",
      },
      translation: [
        "M: Amy, 무슨 일 있어?",
        "W: 새 필통을 잃어버렸어.",
        "M: 아, 정말 안됐다.",
        "W: 너무 슬퍼.",
      ].join("\n"),
    },
    {
      order: 8,
      type: "상황에 알맞은 표현",
      instruction: "다음을 듣고, 금지하는 표현을 고르시오.",
      lines: [
        ["ANN", "Number one."],
        ["W", "Don't run here."],
        ["ANN", "Number two."],
        ["W", "Sit down, please."],
        ["ANN", "Number three."],
        ["W", "Let's play soccer."],
        ["ANN", "Number four."],
        ["W", "Can I come in?"],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 1,
      clue: "Don't run here.",
      explanation:
        "「Don't ~.」는 '~하지 마.'라고 금지하는 표현이다. 따라서 여기서 뛰지 말라고 한 ①이 답이다. ②는 앉으라는 요청, ③은 권유, ④는 허락을 구하는 말이다.",
      translation: [
        "① 여기서 뛰지 마.",
        "② 앉으세요.",
        "③ 축구하자.",
        "④ 들어가도 되나요?",
      ].join("\n"),
    },
    {
      order: 9,
      type: "한 일",
      instruction: "대화를 듣고, Mina가 지난 주말에 한 일을 고르시오.",
      lines: [
        ["M", "Mina, did you go to the park last weekend?"],
        ["W", "No, I didn't. I visited my grandma."],
        ["M", "What did you do there?"],
        ["W", "I made cookies with her."],
      ],
      choices: [
        "공원에 갔다.",
        "할머니와 쿠키를 만들었다.",
        "할머니께 편지를 썼다.",
        "할머니와 자전거를 탔다.",
      ],
      answer: 2,
      clue: "I made cookies with her.",
      explanation:
        "Mina는 지난 주말에 공원에 가지 않고 할머니 댁에 가서 할머니와 쿠키를 만들었다고 했다. 따라서 답은 ②이다.",
      translation: [
        "M: Mina야, 지난 주말에 공원에 갔니?",
        "W: 아니, 안 갔어. 할머니 댁에 갔어.",
        "M: 거기서 뭐 했어?",
        "W: 할머니랑 쿠키를 만들었어.",
      ].join("\n"),
    },
    {
      order: 10,
      type: "이유",
      instruction: "대화를 듣고, Leo가 축구를 할 수 없는 이유를 고르시오.",
      lines: [
        ["W", "Leo, let's play soccer after school."],
        ["M", "Sorry, I can't."],
        ["W", "Why? Do you have homework?"],
        ["M", "No. My leg hurts."],
        ["W", "Oh, that's too bad."],
      ],
      choices: ["다리가 아파서", "숙제가 있어서", "비가 와서", "공이 없어서"],
      answer: 1,
      clue: "No. My leg hurts.",
      explanation:
        "숙제가 있는지 묻자 Leo는 아니라고 하고 다리가 아프다고 했다. 따라서 답은 ①이다.",
      translation: [
        "W: Leo야, 방과 후에 축구하자.",
        "M: 미안, 못 해.",
        "W: 왜? 숙제 있어?",
        "M: 아니. 다리가 아파.",
        "W: 아, 정말 안됐다.",
      ].join("\n"),
    },
    {
      order: 11,
      type: "그림에 알맞은 대화",
      instruction: "그림을 보고, 가장 알맞은 대화를 고르시오.",
      lines: [
        ["ANN", "Number one."],
        ["M", "What time is it?"],
        ["W", "It's ten o'clock."],
        ["ANN", "Number two."],
        ["M", "Let's play soccer."],
        ["W", "Sounds good."],
        ["ANN", "Number three."],
        ["M", "How's the weather?"],
        ["W", "It's snowing."],
        ["ANN", "Number four."],
        ["M", "Is this your eraser?"],
        ["W", "Yes, it is. Thank you."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 4,
      clue: "Is this your eraser?",
      explanation:
        "그림에서 남자아이가 지우개를 들고 여자아이에게 내밀고 있으므로, 네 지우개인지 묻고 고맙다고 답하는 ④가 알맞다.",
      figure: {
        kind: "plain",
        scene:
          "Inside a classroom, simple cute line art for young children, no writing or letters anywhere. " +
          "A boy is holding up a small ERASER and showing it to a girl sitting at her desk; the girl is smiling and reaching out her hand to take it. " +
          "There is NO clock on the wall, NO ball anywhere, and NO window showing the weather.",
      },
      translation: [
        "① M: 몇 시야? / W: 10시야.",
        "② M: 축구하자. / W: 좋아.",
        "③ M: 날씨 어때? / W: 눈이 와.",
        "④ M: 이거 네 지우개니? / W: 응, 맞아. 고마워.",
      ].join("\n"),
    },
    {
      order: 12,
      type: "구체적인 내용",
      instruction: "대화를 듣고, Sam의 나이를 고르시오.",
      lines: [
        ["W", "Hi, I'm Hana. What's your name?"],
        ["M", "My name is Sam."],
        ["W", "I'm ten years old. How old are you?"],
        ["M", "I'm eleven. My brother is nine."],
      ],
      choices: ["9살", "10살", "11살", "12살"],
      answer: 3,
      clue: "I'm eleven. My brother is nine.",
      explanation:
        "Hana는 10살이고, Sam은 자기가 11살이며 남동생이 9살이라고 했다. 따라서 Sam의 나이는 11살이므로 답은 ③이다.",
      translation: [
        "W: 안녕, 나는 Hana야. 네 이름은 뭐니?",
        "M: 내 이름은 Sam이야.",
        "W: 나는 열 살이야. 너는 몇 살이니?",
        "M: 나는 열한 살이야. 내 남동생은 아홉 살이야.",
      ].join("\n"),
    },
    {
      order: 13,
      type: "그림 상황에 알맞은 말",
      instruction: "그림을 보고, 여자아이가 할 말로 알맞은 것을 고르시오.",
      lines: [
        ["ANN", "Number one."],
        ["W", "Happy birthday! This is for you."],
        ["ANN", "Number two."],
        ["W", "Good night. See you tomorrow."],
        ["ANN", "Number three."],
        ["W", "I'm sick. I have a cold."],
        ["ANN", "Number four."],
        ["W", "Nice to meet you, too."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 1,
      clue: "Happy birthday! This is for you.",
      explanation:
        "그림에서 여자아이가 생일 고깔모자를 쓴 남자아이에게 선물을 건네고 있으므로, 생일을 축하하며 선물을 주는 ①이 알맞다.",
      figure: {
        kind: "plain",
        scene:
          "A birthday party at home, simple cute line art for young children, no writing or letters anywhere. " +
          "A boy wearing a party hat stands next to a table with a birthday cake with candles. " +
          "A girl is smiling and HANDING him a wrapped GIFT BOX with a ribbon. It is daytime and both children look happy.",
      },
      translation: [
        "① 생일 축하해! 이거 너 주는 거야.",
        "② 잘 자. 내일 봐.",
        "③ 나 아파. 감기에 걸렸어.",
        "④ 나도 만나서 반가워.",
      ].join("\n"),
    },
    {
      order: 14,
      type: "위치",
      instruction: "대화를 듣고, 모자의 위치를 고르시오.",
      lines: [
        ["M", "Jiwoo, where is my cap?"],
        ["W", "Is it on your bed?"],
        ["M", "No, it isn't."],
        ["W", "Oh, look! It's under the desk."],
        ["M", "Yes, it is. Thank you."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 2,
      clue: "Oh, look! It's under the desk.",
      explanation:
        "침대 위에 있는지 묻자 남자아이는 아니라고 했고, 여자아이가 책상 밑에 있다고 했다. 따라서 책상 밑인 ②가 답이다.",
      figure: {
        kind: "figure4",
        spots: [[0.14, 0.71], [0.50, 0.63], [0.62, 0.71], [0.86, 0.71]],
        scene:
          "A child's bedroom, simple cute line art for young children, no writing or letters anywhere, and NO cap drawn anywhere. " +
          "On the LEFT is a BED with a pillow and a blanket; the top of the bed is clearly empty. " +
          "In the CENTER is a DESK with an empty open space UNDER it. " +
          "On the RIGHT side of the floor is an open TOY BOX. " +
          "In front of the desk, a little to the right, is a CHAIR with an empty seat. " +
          "Leave clear empty space on the bed, under the desk, in the toy box and on the chair seat for number labels. " +
          "Labels: ① on the bed, ② under the desk, ③ in the toy box, ④ on the chair.",
      },
      translation: [
        "M: 지우야, 내 모자 어디 있어?",
        "W: 네 침대 위에 있니?",
        "M: 아니, 없어.",
        "W: 아, 봐! 책상 밑에 있어.",
        "M: 응, 맞아. 고마워.",
      ].join("\n"),
    },
    {
      order: 15,
      type: "구체적인 내용",
      instruction: "대화를 듣고, 두 사람이 만날 시각을 고르시오.",
      lines: [
        ["M", "Let's play badminton today, Sujin."],
        ["W", "Sounds good. What time?"],
        ["M", "At three o'clock?"],
        ["W", "Sorry. I have a piano lesson at three. How about four?"],
        ["M", "Okay. See you at four."],
      ],
      choices: ["2시", "3시", "3시 30분", "4시"],
      answer: 4,
      clue: "Okay. See you at four.",
      explanation:
        "남자아이가 3시를 말했지만 Sujin은 3시에 피아노 수업이 있다며 4시가 어떠냐고 했고, 남자아이가 4시에 보자고 했다. 따라서 답은 ④이다.",
      translation: [
        "M: 수진아, 오늘 배드민턴 치자.",
        "W: 좋아. 몇 시에?",
        "M: 3시 어때?",
        "W: 미안. 3시에 피아노 수업이 있어. 4시는 어때?",
        "M: 좋아. 4시에 보자.",
      ].join("\n"),
    },
    {
      order: 16,
      type: "대화 장소",
      instruction: "대화를 듣고, 대화가 이루어지는 장소를 고르시오.",
      lines: [
        ["W", "Hello. Can I help you?"],
        ["M", "Yes. Do you have erasers?"],
        ["W", "Yes. They're over there, next to the pencils."],
        ["M", "Thank you. I'll buy two."],
      ],
      choices: ["도서관", "병원", "문구점", "빵집"],
      answer: 3,
      clue: "Yes. Do you have erasers?",
      explanation:
        "남자아이가 지우개가 있는지 묻자 연필 옆에 있다고 했고, 남자아이는 두 개를 사겠다고 했다. 지우개와 연필을 파는 곳이므로 답은 ③ 문구점이다.",
      translation: [
        "W: 안녕하세요. 도와드릴까요?",
        "M: 네. 지우개 있어요?",
        "W: 네. 저쪽 연필 옆에 있어요.",
        "M: 고맙습니다. 두 개 살게요.",
      ].join("\n"),
    },
    {
      order: 17,
      type: "그림에 알맞은 설명",
      instruction: "그림을 보고, 그림에 알맞은 설명을 고르시오.",
      lines: [
        ["ANN", "Number one."],
        ["M", "A boy is playing the piano."],
        ["ANN", "Number two."],
        ["M", "A girl is dancing."],
        ["ANN", "Number three."],
        ["M", "A girl is singing a song."],
        ["ANN", "Number four."],
        ["M", "A boy is reading a book."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 3,
      clue: "A girl is singing a song.",
      explanation: "그림 속 여자아이가 마이크를 들고 노래를 부르고 있으므로 답은 ③이다.",
      figure: {
        kind: "plain",
        scene:
          "Only ONE child in the picture: a girl standing still on a small stage, holding a microphone with both hands and SINGING with her mouth open, music notes floating around her. " +
          "She is not dancing (feet together, standing still). There is NO boy, NO piano and NO book anywhere. " +
          "Simple cute line art for young children, no writing or letters anywhere.",
      },
      translation: [
        "① 남자아이가 피아노를 치고 있다.",
        "② 여자아이가 춤을 추고 있다.",
        "③ 여자아이가 노래를 부르고 있다.",
        "④ 남자아이가 책을 읽고 있다.",
      ].join("\n"),
    },
    {
      order: 18,
      type: "이어질 응답(어색한 것)",
      instruction: "다음을 듣고, 질문에 대한 응답으로 알맞지 않은 것을 고르시오.",
      lines: [
        ["W", "Can you play the violin?"],
        ["ANN", "Number one."],
        ["M", "Yes, I can."],
        ["ANN", "Number two."],
        ["M", "No, I can't."],
        ["ANN", "Number three."],
        ["M", "Yes. I play it every day."],
        ["ANN", "Number four."],
        ["M", "It's on the desk."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 4,
      clue: "Can you play the violin?",
      explanation:
        "바이올린을 켤 수 있는지 물었으므로 할 수 있다(①), 할 수 없다(②), 매일 켠다(③)는 알맞다. 책상 위에 있다는 ④는 위치를 말하는 것이라 알맞지 않다.",
      translation: [
        "W: 너는 바이올린을 켤 수 있니?",
        "① 응, 할 수 있어.",
        "② 아니, 못 해.",
        "③ 응. 나는 매일 켜.",
        "④ 그것은 책상 위에 있어.",
      ].join("\n"),
    },
    {
      order: 19,
      type: "이어질 응답",
      instruction: "대화를 듣고, 마지막 말에 이어질 응답으로 알맞은 것을 고르시오.",
      lines: [
        ["W", "Hi, Minho. What are you doing?"],
        ["M", "I'm making a paper plane."],
        ["W", "Wow, it's cool!"],
        ["M", "Do you want one?"],
        ["ANN", "Number one."],
        ["W", "Yes, please. Thank you!"],
        ["ANN", "Number two."],
        ["W", "I'm eleven years old."],
        ["ANN", "Number three."],
        ["W", "It's sunny today."],
        ["ANN", "Number four."],
        ["W", "No, it's not mine."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 1,
      clue: "Do you want one?",
      explanation:
        "종이비행기를 하나 갖고 싶은지 물었으므로, 응, 고맙다고 답하는 ①이 알맞다. ④는 물건의 주인을 물을 때 하는 대답이라 어색하다.",
      translation: [
        "W: 안녕, 민호야. 뭐 하고 있어?",
        "M: 종이비행기를 만들고 있어.",
        "W: 와, 멋지다!",
        "M: 너도 하나 갖고 싶어?",
        "① 응, 줘. 고마워!",
        "② 나는 열한 살이야.",
        "③ 오늘은 화창해.",
        "④ 아니, 그건 내 것이 아니야.",
      ].join("\n"),
    },
    {
      order: 20,
      type: "이어질 응답",
      instruction: "대화를 듣고, 마지막 말에 이어질 응답으로 알맞은 것을 고르시오.",
      lines: [
        ["M", "What time is it, Emma?"],
        ["W", "It's twelve o'clock."],
        ["M", "I'm hungry. Let's have lunch."],
        ["ANN", "Number one."],
        ["W", "It's one o'clock."],
        ["ANN", "Number two."],
        ["W", "Yes, I can."],
        ["ANN", "Number three."],
        ["W", "Sounds good. Let's go."],
        ["ANN", "Number four."],
        ["W", "I'm fine, thank you."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 3,
      clue: "I'm hungry. Let's have lunch.",
      explanation:
        "배가 고프다며 점심을 먹자고 했으므로, 좋다며 가자고 답하는 ③이 알맞다. ①은 시각을 말하는 대답이고, ②는 할 수 있는지 물을 때의 대답이다.",
      translation: [
        "M: 몇 시야, Emma?",
        "W: 12시야.",
        "M: 배고파. 점심 먹자.",
        "① 1시야.",
        "② 응, 할 수 있어.",
        "③ 좋아. 가자.",
        "④ 잘 지내, 고마워.",
      ].join("\n"),
    },
  ],
};
