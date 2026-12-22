/** 초5 듣기 1회 — 사람이 직접 쓴 회차 (2026-12-14 시안) */
import type { SetSpec } from "../spec.ts";

export const spec: SetSpec = {
  title: "초5 1회",
  gradeLevel: "elem5",
  speechSpeed: 0.8,
  folder: "초5 듣기",
  questions: [
    {
      order: 1,
      type: "그림에 알맞은 대화",
      instruction: "그림을 보고, 가장 알맞은 대화를 고르시오.",
      lines: [
        ["ANN", "Number one."],
        ["M", "Where are you from?"],
        ["W", "I'm from Canada."],
        ["ANN", "Number two."],
        ["M", "How much is this cap?"],
        ["W", "It's ten dollars."],
        ["ANN", "Number three."],
        ["M", "What grade are you in?"],
        ["W", "I'm in the fifth grade."],
        ["ANN", "Number four."],
        ["M", "Can I sit here?"],
        ["W", "Sure. Go ahead."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 2,
      clue: "How much is this cap?",
      explanation:
        "그림은 가게에서 남자아이가 모자를 들고 점원에게 값을 묻는 장면이다. 모자 값을 묻고 답하는 ②의 대화가 알맞다. 따라서 답은 ②이다.",
      figure: {
        kind: "plain",
        scene:
          "One scene, colorful children's book illustration, no writing, letters or numbers anywhere. " +
          "Inside a small clothing store. A boy of about eleven stands at the counter holding up a blue baseball cap and looking at it curiously, as if asking its price. " +
          "Behind the counter a friendly woman shop clerk in an apron smiles at him. " +
          "Shelves with more caps and T-shirts behind them. A small blank price tag hangs from the cap (no number on it).",
      },
      translation: [
        "① M: 너는 어디에서 왔니? / W: 나는 캐나다에서 왔어.",
        "② M: 이 모자는 얼마예요? / W: 10달러예요.",
        "③ M: 너는 몇 학년이니? / W: 나는 5학년이야.",
        "④ M: 여기 앉아도 되니? / W: 물론이지. 앉아.",
      ].join("\n"),
    },
    {
      order: 2,
      type: "언제 하는 대화",
      instruction: "대화를 듣고, 언제 나누는 대화인지 고르시오.",
      lines: [
        ["W", "Minho, I won first prize in the drawing contest!"],
        ["M", "Wow, congratulations! What did you draw?"],
        ["W", "I drew my dog, Coco."],
        ["M", "That's great. I'm so happy for you."],
      ],
      choices: ["사과할 때", "길을 물을 때", "축하할 때", "허락을 구할 때"],
      answer: 3,
      clue: "Wow, congratulations! What did you draw?",
      explanation:
        "여자아이가 그리기 대회에서 1등을 했다고 하자 남자아이가 Congratulations!라고 축하하고 있다. 따라서 답은 ③이다.",
      translation: [
        "W: 민호야, 나 그리기 대회에서 1등 했어!",
        "M: 와, 축하해! 뭘 그렸어?",
        "W: 우리 개 코코를 그렸어.",
        "M: 정말 멋지다. 나도 정말 기뻐.",
      ].join("\n"),
    },
    {
      order: 3,
      type: "두 사람의 관계",
      instruction: "대화를 듣고, 두 사람은 어떤 관계인지 고르시오.",
      lines: [
        ["M", "Excuse me, Ms. Park. Can I come in?"],
        ["W", "Sure. What's wrong, Junho?"],
        ["M", "I have a headache. I can't go to P.E. class."],
        ["W", "Let's see. Oh, you have a fever."],
        ["W", "Lie down on the bed here and rest."],
        ["M", "Thank you, Ms. Park."],
      ],
      choices: ["엄마 – 아들", "점원 – 손님", "버스 기사 – 승객", "보건 선생님 – 학생"],
      answer: 4,
      clue: "Lie down on the bed here and rest.",
      explanation:
        "머리가 아파 체육 수업에 못 간다는 학생에게 박 선생님이 열을 재 보고 침대에 누워 쉬라고 한다. 학교 보건실에서 나누는 대화이므로 보건 선생님과 학생의 관계이다. 따라서 답은 ④이다.",
      translation: [
        "M: 실례합니다, 박 선생님. 들어가도 될까요?",
        "W: 그럼. 어디가 안 좋니, 준호야?",
        "M: 머리가 아파요. 체육 수업에 못 가겠어요.",
        "W: 어디 보자. 아, 열이 있구나.",
        "W: 여기 침대에 누워서 쉬렴.",
        "M: 고맙습니다, 박 선생님.",
      ].join("\n"),
    },
    {
      order: 4,
      type: "내용에 알맞은 그림",
      instruction: "대화를 듣고, 남자아이가 되고 싶은 것을 고르시오.",
      lines: [
        ["W", "Tom, what do you want to be?"],
        ["M", "I want to be a pilot."],
        ["W", "A pilot? Why?"],
        ["M", "I want to fly to many countries."],
        ["W", "Cool! I want to be a singer."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 1,
      clue: "I want to be a pilot.",
      explanation:
        "남자아이(Tom)는 여러 나라로 날아가고 싶어서 비행기 조종사가 되고 싶다고 했다. 가수는 여자아이가 되고 싶은 것이다. 따라서 답은 ①이다.",
      figure: {
        kind: "grid4",
        scene:
          "Four panels side by side as four choices, colorful children's book illustration, no writing or letters anywhere. " +
          "① a smiling pilot in a pilot's uniform and cap standing in front of a large airplane. " +
          "② a singer holding a microphone and singing on a stage. " +
          "③ a cook in a white chef's hat and apron stirring a pot in a kitchen. " +
          "④ a doctor in a white coat with a stethoscope around the neck.",
      },
      translation: [
        "W: 톰, 너는 무엇이 되고 싶니?",
        "M: 나는 비행기 조종사가 되고 싶어.",
        "W: 조종사? 왜?",
        "M: 여러 나라로 날아가고 싶거든.",
        "W: 멋지다! 나는 가수가 되고 싶어.",
      ].join("\n"),
    },
    {
      order: 5,
      type: "자연스러운 응답",
      instruction: "다음을 듣고, 알맞은 응답을 고르시오.",
      lines: [
        ["W", "How often do you play soccer?"],
        ["ANN", "Number one."],
        ["M", "I play it in the park."],
        ["ANN", "Number two."],
        ["M", "Yes, I like soccer."],
        ["ANN", "Number three."],
        ["M", "With my brother."],
        ["ANN", "Number four."],
        ["M", "I play it every Sunday."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 4,
      clue: "I play it every Sunday.",
      explanation:
        "축구를 얼마나 자주 하는지(How often) 물었으므로 「일요일마다 한다」고 횟수를 말한 ④가 알맞다. ①은 장소, ③은 함께하는 사람을 말하고, ②는 Yes/No로 답할 질문이 아니다. 따라서 답은 ④이다.",
      translation: [
        "W: 너는 얼마나 자주 축구를 하니?",
        "① M: 나는 공원에서 해.",
        "② M: 응, 나는 축구를 좋아해.",
        "③ M: 우리 형이랑.",
        "④ M: 나는 일요일마다 해.",
      ].join("\n"),
    },
    {
      order: 6,
      type: "그림 보고 할 말",
      instruction: "그림을 보고, 여자아이가 할 말로 알맞은 것을 고르시오.",
      lines: [
        ["ANN", "Number one."],
        ["W", "Can I sit here?"],
        ["ANN", "Number two."],
        ["W", "I'm sorry I'm late."],
        ["ANN", "Number three."],
        ["W", "Where is the library?"],
        ["ANN", "Number four."],
        ["W", "How much is it?"],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 1,
      clue: "Can I sit here?",
      explanation:
        "도서관에서 책을 든 여자아이가 남자아이 옆 빈 의자를 가리키고 있으므로 앉아도 되는지 허락을 구하는 ①이 알맞다. 이미 도서관 안이므로 ③은 맞지 않다. 따라서 답은 ①이다.",
      figure: {
        kind: "plain",
        scene:
          "One scene, colorful children's book illustration, no writing or letters anywhere. " +
          "Inside a quiet school library with bookshelves. A boy sits at a long table reading a book. " +
          "Next to him is an empty chair. A girl holding two books stands beside the empty chair, pointing at it politely and looking at the boy, as if asking to sit there.",
      },
      translation: [
        "① W: 여기 앉아도 되니?",
        "② W: 늦어서 미안해.",
        "③ W: 도서관이 어디에 있니?",
        "④ W: 이거 얼마예요?",
      ].join("\n"),
    },
    {
      order: 7,
      type: "구체적인 내용",
      instruction: "대화를 듣고, 남자아이가 지불할 금액을 고르시오.",
      lines: [
        ["M", "Excuse me. How much is this notebook?"],
        ["W", "It's one thousand won."],
        ["M", "And how much is this pen?"],
        ["W", "It's five hundred won."],
        ["M", "I'll take two notebooks and one pen."],
      ],
      choices: ["1,500원", "2,000원", "2,500원", "3,000원"],
      answer: 3,
      clue: "I'll take two notebooks and one pen.",
      explanation:
        "공책은 1,000원, 펜은 500원이다. 공책 두 권(2,000원)과 펜 한 자루(500원)를 사므로 2,500원을 낸다. 따라서 답은 ③이다.",
      translation: [
        "M: 실례합니다. 이 공책은 얼마예요?",
        "W: 1,000원이에요.",
        "M: 그리고 이 펜은 얼마예요?",
        "W: 500원이에요.",
        "M: 공책 두 권과 펜 한 자루 살게요.",
      ].join("\n"),
    },
    {
      order: 8,
      type: "할 일",
      instruction: "대화를 듣고, 두 사람이 이번 토요일에 할 일을 고르시오.",
      lines: [
        ["W", "Jiho, what do you want to do this Saturday?"],
        ["M", "I want to go swimming. How about you?"],
        ["W", "I can't swim. Let's play badminton."],
        ["M", "But it will rain on Saturday."],
        ["M", "Let's watch a movie."],
        ["W", "Okay. Good idea!"],
      ],
      choices: ["수영하기", "배드민턴 치기", "영화 보기", "자전거 타기"],
      answer: 3,
      clue: "Let's watch a movie.",
      explanation:
        "여자아이는 수영을 못 해서 배드민턴을 하자고 했지만, 토요일에 비가 온다고 해서 남자아이가 영화를 보자고 했고 여자아이가 좋다고 했다. 따라서 답은 ③이다.",
      translation: [
        "W: 지호야, 이번 토요일에 뭐 하고 싶어?",
        "M: 나는 수영하러 가고 싶어. 너는?",
        "W: 나는 수영을 못 해. 배드민턴 치자.",
        "M: 그런데 토요일에 비가 올 거야.",
        "M: 영화 보자.",
        "W: 그래. 좋은 생각이야!",
      ].join("\n"),
    },
    {
      order: 9,
      type: "그림 보고 이어질 응답",
      instruction: "그림을 보고, 이어질 응답으로 가장 알맞은 것을 고르시오.",
      lines: [
        ["M", "Excuse me. Where is the post office?"],
        ["ANN", "Number one."],
        ["W", "I like sending letters."],
        ["ANN", "Number two."],
        ["W", "Go straight one block. It's on your right."],
        ["ANN", "Number three."],
        ["W", "It's five o'clock."],
        ["ANN", "Number four."],
        ["W", "I'm from Korea."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 2,
      clue: "Go straight one block. It's on your right.",
      explanation:
        "길에서 지도를 든 남자가 우체국이 어디인지 묻고 있으므로 가는 길을 알려 주는 ②가 알맞다. 따라서 답은 ②이다.",
      figure: {
        kind: "plain",
        scene:
          "One scene, colorful children's book illustration, no writing, letters or signs with words anywhere. " +
          "On a sunny town street. A tall man holding an open map looks puzzled and talks to a girl of about eleven with a school backpack. " +
          "The girl is about to point down the street. Shops and trees line the street behind them.",
      },
      translation: [
        "M: 실례합니다. 우체국이 어디에 있나요?",
        "① W: 저는 편지 보내는 걸 좋아해요.",
        "② W: 한 블록 곧장 가세요. 오른쪽에 있어요.",
        "③ W: 다섯 시예요.",
        "④ W: 저는 한국에서 왔어요.",
      ].join("\n"),
    },
    {
      order: 10,
      type: "그림 보고 할 말",
      instruction: "그림을 보고, 남자아이가 할 말로 알맞은 것을 고르시오.",
      lines: [
        ["ANN", "Number one."],
        ["M", "I'm sorry I'm late."],
        ["ANN", "Number two."],
        ["M", "Congratulations!"],
        ["ANN", "Number three."],
        ["M", "Can I borrow your eraser?"],
        ["ANN", "Number four."],
        ["M", "Help yourself."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 1,
      clue: "I'm sorry I'm late.",
      explanation:
        "수업이 이미 시작된 교실에 남자아이가 숨을 헐떡이며 들어오고 선생님이 벽시계를 가리키고 있다. 늦어서 미안하다고 사과하는 ①이 알맞다. 따라서 답은 ①이다.",
      figure: {
        kind: "plain",
        scene:
          "One scene, colorful children's book illustration, no writing, letters or numbers anywhere. " +
          "A classroom where the lesson has already started: students are sitting at their desks with open books. " +
          "A boy with a backpack is rushing in through the classroom door, out of breath and sweating, with an embarrassed face. " +
          "The woman teacher at the front is pointing at the wall clock, whose hands show ten past nine.",
      },
      translation: [
        "① M: 늦어서 죄송해요.",
        "② M: 축하해!",
        "③ M: 지우개 좀 빌려도 될까?",
        "④ M: 마음껏 먹어.",
      ].join("\n"),
    },
    {
      order: 11,
      type: "구체적인 내용",
      instruction: "대화를 듣고, 여자아이의 생일을 고르시오.",
      lines: [
        ["M", "Sora, when is your birthday?"],
        ["W", "It's on July twelfth. When is yours?"],
        ["M", "My birthday is on July twentieth."],
        ["W", "Wow, our birthdays are in the same month!"],
        ["M", "Let's have a party together!"],
      ],
      choices: ["6월 12일", "7월 12일", "7월 20일", "6월 20일"],
      answer: 2,
      clue: "It's on July twelfth. When is yours?",
      explanation:
        "여자아이(소라)의 생일은 7월 12일이다. 7월 20일은 남자아이의 생일이다. 따라서 답은 ②이다.",
      translation: [
        "M: 소라야, 네 생일은 언제니?",
        "W: 7월 12일이야. 네 생일은 언제야?",
        "M: 내 생일은 7월 20일이야.",
        "W: 와, 우리 생일이 같은 달이네!",
        "M: 같이 파티하자!",
      ].join("\n"),
    },
    {
      order: 12,
      type: "내용 일치",
      instruction: "대화를 듣고, 대화의 내용과 일치하지 않는 것을 고르시오.",
      lines: [
        ["W", "Minsu, what did you do last weekend?"],
        ["M", "I went to the beach with my family."],
        ["W", "Sounds fun! What did you do there?"],
        ["M", "I swam in the sea. I made a sandcastle, too."],
        ["W", "Did you have a good time?"],
        ["M", "Yes, but it was very hot."],
      ],
      choices: [
        "민수는 지난 주말에 바닷가에 갔다.",
        "민수는 가족과 함께 갔다.",
        "민수는 바다에서 수영을 했다.",
        "그날 날씨가 추웠다.",
      ],
      answer: 4,
      clue: "Yes, but it was very hot.",
      explanation:
        "민수는 즐거웠지만 날씨가 아주 더웠다고 했다. 날씨가 추웠다는 ④는 대화 내용과 다르다. 따라서 답은 ④이다.",
      translation: [
        "W: 민수야, 지난 주말에 뭐 했어?",
        "M: 가족이랑 바닷가에 갔어.",
        "W: 재미있었겠다! 거기서 뭐 했어?",
        "M: 바다에서 수영했어. 모래성도 만들었어.",
        "W: 즐거웠니?",
        "M: 응, 그런데 아주 더웠어.",
      ].join("\n"),
    },
    {
      order: 13,
      type: "내용에 알맞은 그림",
      instruction: "대화를 듣고, 여자아이가 아픈 곳을 고르시오.",
      lines: [
        ["M", "Yuna, you don't look well. What's wrong?"],
        ["W", "I have a sore throat."],
        ["M", "Did you sing a lot yesterday?"],
        ["W", "Yes. I sang at my friend's birthday party."],
        ["M", "Drink some warm water and take some rest."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 3,
      clue: "I have a sore throat.",
      explanation:
        "유나는 목이 아프다(sore throat)고 했고, 어제 친구 생일 파티에서 노래를 많이 불렀다. 목을 잡고 있는 그림이 알맞다. 따라서 답은 ③이다.",
      figure: {
        kind: "grid4",
        scene:
          "Four panels side by side as four choices, colorful children's book illustration, no writing or letters anywhere. Each panel shows the same girl of about eleven with a painful face. " +
          "① the girl holding her head with both hands (headache). " +
          "② the girl holding her stomach with both hands (stomachache). " +
          "③ the girl touching her throat with one hand, looking like it hurts to swallow (sore throat). " +
          "④ the girl holding one swollen cheek (toothache).",
      },
      translation: [
        "M: 유나야, 몸이 안 좋아 보여. 어디가 아프니?",
        "W: 목이 아파.",
        "M: 어제 노래를 많이 불렀니?",
        "W: 응. 친구 생일 파티에서 노래했어.",
        "M: 따뜻한 물을 마시고 좀 쉬어.",
      ].join("\n"),
    },
    {
      order: 14,
      type: "대화 상황",
      instruction: "대화를 듣고, 어떤 상황에서 이루어지는 대화인지 고르시오.",
      lines: [
        ["M", "Hi, Amy. What's wrong?"],
        ["W", "I can't find my cat, Momo."],
        ["M", "Oh, no! When did you see her last?"],
        ["W", "This morning. She was in the garden."],
        ["M", "Don't worry. I'll help you find her."],
      ],
      choices: [
        "고양이를 사려는 상황",
        "잃어버린 고양이를 찾는 상황",
        "고양이를 병원에 데려가는 상황",
        "친구를 정원에 초대하는 상황",
      ],
      answer: 2,
      clue: "I can't find my cat, Momo.",
      explanation:
        "에이미는 고양이 모모를 찾을 수 없다고 했고, 남자아이가 찾는 것을 도와주겠다고 했다. 잃어버린 고양이를 찾는 상황이다. 따라서 답은 ②이다.",
      translation: [
        "M: 안녕, 에이미. 무슨 일 있어?",
        "W: 우리 고양이 모모를 찾을 수가 없어.",
        "M: 이런! 마지막으로 언제 봤어?",
        "W: 오늘 아침에. 정원에 있었어.",
        "M: 걱정 마. 내가 찾는 걸 도와줄게.",
      ].join("\n"),
    },
    {
      order: 15,
      type: "그림과 일치하는 내용",
      instruction: "그림을 보고, 그림의 내용과 일치하는 것을 고르시오.",
      lines: [
        ["ANN", "Number one."],
        ["W", "The boy is flying a kite."],
        ["ANN", "Number two."],
        ["W", "The girl is reading a book under a tree."],
        ["ANN", "Number three."],
        ["W", "The dog is running fast."],
        ["ANN", "Number four."],
        ["W", "It is raining in the park."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 2,
      clue: "The girl is reading a book under a tree.",
      explanation:
        "그림에서 여자아이는 나무 아래에서 책을 읽고 있다. 남자아이는 연이 아니라 자전거를 타고 있고, 개는 잠을 자고 있으며, 날씨는 맑다. 따라서 답은 ②이다.",
      figure: {
        kind: "plain",
        scene:
          "One scene, colorful children's book illustration, no writing or letters anywhere. " +
          "A sunny park with a bright blue sky and no clouds or rain. " +
          "On the left, a boy is riding a bicycle on a path (no kite anywhere in the picture). " +
          "On the right, a girl sits on the grass under a big tree, reading a book. " +
          "In the front, a dog is lying on the grass, sleeping with its eyes closed.",
      },
      translation: [
        "① W: 남자아이가 연을 날리고 있다.",
        "② W: 여자아이가 나무 아래에서 책을 읽고 있다.",
        "③ W: 개가 빠르게 달리고 있다.",
        "④ W: 공원에 비가 오고 있다.",
      ].join("\n"),
    },
    {
      order: 16,
      type: "알맞게 짝지어진 것",
      instruction: "대화를 듣고, 요일과 남자아이가 하는 일이 바르게 짝지어진 것을 고르시오.",
      lines: [
        ["W", "Kevin, you're busy every day."],
        ["M", "Yes. I have swimming lessons on Mondays."],
        ["W", "What about Tuesdays?"],
        ["M", "I play soccer with my friends on Tuesdays."],
        ["W", "And on Fridays?"],
        ["M", "I always go to the library on Fridays."],
      ],
      choices: ["월요일 – 축구", "화요일 – 수영", "금요일 – 도서관 가기", "화요일 – 도서관 가기"],
      answer: 3,
      clue: "I always go to the library on Fridays.",
      explanation:
        "케빈은 월요일에 수영 수업, 화요일에 친구들과 축구, 금요일에는 늘 도서관에 간다. 바르게 짝지어진 것은 ③이다.",
      translation: [
        "W: 케빈, 너는 매일 바쁘구나.",
        "M: 응. 월요일마다 수영 수업이 있어.",
        "W: 화요일에는?",
        "M: 화요일마다 친구들이랑 축구를 해.",
        "W: 그럼 금요일에는?",
        "M: 금요일에는 늘 도서관에 가.",
      ].join("\n"),
    },
    {
      order: 17,
      type: "내용에 알맞은 그림",
      instruction: "대화를 듣고, 남자아이가 어젯밤에 한 일을 고르시오.",
      lines: [
        ["W", "Hojun, you look tired today."],
        ["M", "Yes. I went to bed late last night."],
        ["W", "Why? Did you play computer games?"],
        ["M", "No. I watched a soccer game on TV."],
        ["W", "Oh, did your team win?"],
        ["M", "Yes, it did!"],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 4,
      clue: "No. I watched a soccer game on TV.",
      explanation:
        "호준이는 어젯밤 늦게까지 컴퓨터 게임을 한 것이 아니라 TV로 축구 경기를 봤다고 했다. 따라서 답은 ④이다.",
      figure: {
        kind: "grid4",
        scene:
          "Four panels side by side as four choices, colorful children's book illustration, no writing, letters or numbers anywhere. Each panel shows the same boy of about eleven at night (dark window). " +
          "① the boy sitting at a desk playing a computer game with a keyboard and mouse. " +
          "② the boy sleeping in his bed under a blanket. " +
          "③ the boy kicking a soccer ball on an outdoor field. " +
          "④ the boy sitting on a sofa watching a soccer game on a TV screen, cheering.",
      },
      translation: [
        "W: 호준아, 오늘 피곤해 보여.",
        "M: 응. 어젯밤에 늦게 잤어.",
        "W: 왜? 컴퓨터 게임 했어?",
        "M: 아니. TV로 축구 경기를 봤어.",
        "W: 아, 너희 팀이 이겼니?",
        "M: 응, 이겼어!",
      ].join("\n"),
    },
    {
      order: 18,
      type: "이어질 응답",
      instruction: "대화를 듣고, 마지막 말에 이어질 응답으로 가장 알맞은 것을 고르시오.",
      lines: [
        ["M", "Hi, I'm Daniel. I'm new here."],
        ["W", "Hi, Daniel. I'm Jisu. Where are you from?"],
        ["M", "I'm from Australia."],
        ["W", "Wow! What grade are you in?"],
        ["M", "I'm in the fifth grade. How about you?"],
        ["ANN", "Number one."],
        ["W", "I'm in the fifth grade, too."],
        ["ANN", "Number two."],
        ["W", "It's on the third floor."],
        ["ANN", "Number three."],
        ["W", "I want to go to Australia."],
        ["ANN", "Number four."],
        ["W", "Yes, I'm new here."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 1,
      clue: "I'm in the fifth grade. How about you?",
      explanation:
        "대니얼이 자기는 5학년이라고 하며 지수는 몇 학년인지(How about you?) 물었으므로 「나도 5학년이야」라고 답하는 ①이 알맞다. 새로 온 사람은 대니얼이므로 ④는 맞지 않다. 따라서 답은 ①이다.",
      translation: [
        "M: 안녕, 나는 대니얼이야. 여기 새로 왔어.",
        "W: 안녕, 대니얼. 나는 지수야. 너는 어디에서 왔니?",
        "M: 나는 호주에서 왔어.",
        "W: 와! 너는 몇 학년이니?",
        "M: 나는 5학년이야. 너는?",
        "① W: 나도 5학년이야.",
        "② W: 그건 3층에 있어.",
        "③ W: 나는 호주에 가고 싶어.",
        "④ W: 응, 나는 여기 새로 왔어.",
      ].join("\n"),
    },
    {
      order: 19,
      type: "이어질 응답",
      instruction: "대화를 듣고, 마지막 말에 이어질 응답으로 가장 알맞은 것을 고르시오.",
      lines: [
        ["W", "Dad, can I go to the park with Mina?"],
        ["M", "Did you finish your homework?"],
        ["W", "Yes, I did. I finished it an hour ago."],
        ["M", "Okay. But come back by six."],
        ["ANN", "Number one."],
        ["W", "Okay, I will. Thanks, Dad."],
        ["ANN", "Number two."],
        ["W", "No, I didn't."],
        ["ANN", "Number three."],
        ["W", "It's six o'clock now."],
        ["ANN", "Number four."],
        ["W", "I'm sorry to hear that."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 1,
      clue: "Okay. But come back by six.",
      explanation:
        "아빠가 공원에 가도 좋지만 6시까지 돌아오라고 했으므로 「네, 그럴게요. 고마워요, 아빠」라고 답하는 ①이 알맞다. ②는 숙제를 했다는 앞의 말과 맞지 않다. 따라서 답은 ①이다.",
      translation: [
        "W: 아빠, 미나랑 공원에 가도 돼요?",
        "M: 숙제는 다 했니?",
        "W: 네, 했어요. 한 시간 전에 끝냈어요.",
        "M: 좋아. 하지만 6시까지 돌아오렴.",
        "① W: 네, 그럴게요. 고마워요, 아빠.",
        "② W: 아니요, 안 했어요.",
        "③ W: 지금 6시예요.",
        "④ W: 그것참 안됐네요.",
      ].join("\n"),
    },
    {
      order: 20,
      type: "이어질 응답(알맞지 않은 것)",
      instruction: "대화를 듣고, 마지막 말에 이어질 응답으로 알맞지 않은 것을 고르시오.",
      lines: [
        ["M", "Hana, what's your favorite subject?"],
        ["W", "I like music. What about you, Jun?"],
        ["M", "My favorite subject is P.E."],
        ["W", "I see. You're good at sports."],
        ["M", "Thanks. Why do you like music?"],
        ["ANN", "Number one."],
        ["W", "Because I love singing."],
        ["ANN", "Number two."],
        ["W", "Because I can play the violin."],
        ["ANN", "Number three."],
        ["W", "Because it's fun for me."],
        ["ANN", "Number four."],
        ["W", "Because I don't like music."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 4,
      clue: "Thanks. Why do you like music?",
      explanation:
        "준이가 하나에게 음악을 왜 좋아하는지 물었다. ①~③은 음악을 좋아하는 까닭으로 알맞지만, ④ 「음악을 좋아하지 않기 때문이야」는 음악을 좋아한다는 앞의 말과 맞지 않다. 따라서 답은 ④이다.",
      translation: [
        "M: 하나야, 네가 가장 좋아하는 과목은 뭐야?",
        "W: 나는 음악을 좋아해. 너는, 준아?",
        "M: 내가 가장 좋아하는 과목은 체육이야.",
        "W: 그렇구나. 너는 운동을 잘하지.",
        "M: 고마워. 너는 음악을 왜 좋아해?",
        "① W: 노래 부르는 걸 정말 좋아하기 때문이야.",
        "② W: 바이올린을 연주할 수 있기 때문이야.",
        "③ W: 나한테는 재미있기 때문이야.",
        "④ W: 음악을 좋아하지 않기 때문이야.",
      ].join("\n"),
    },
  ],
};
