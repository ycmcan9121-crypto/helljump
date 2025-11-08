let player;
let platforms = []; // 모든 발판 (일반, 움직이는, 부서지는)
let wings = [];
let obstacles = []; // 지옥 불덩이 (수직)
let horizontalHazards = []; // *** 새로 추가: 수평 레이저 배열 ***
let gravity;

let score = 0;
const winScore = 500; // 목표 점수 500점

// 게임 상태 관리: 'playing', 'gameOver', 'win'
let gameState = 'playing';

let hellColor, heavenColor;

// 다시 시작 버튼 영역
let retryButton;

// --- 동적 맵 및 카메라 관련 변수 ---
let cameraY; 
let nextPlatformY;
// --- ---

function setup() {
  createCanvas(800, 600);
  
  hellColor = color(150, 40, 0); 
  heavenColor = color(135, 206, 250); 
  gravity = createVector(0, 0.5);

  retryButton = createButton('다시 시작');
  retryButton.position(width / 2 - 50, height / 2 + 80);
  retryButton.mousePressed(resetGame);
  retryButton.hide(); 
  
  resetGame();
}

function draw() {
  switch (gameState) {
    case 'playing':
      drawPlaying();
      break;
    case 'gameOver':
      drawGameOver();
      break;
    case 'win':
      drawWin();
      break;
  }
}

// ---------------------------------
// 게임 상태별 그리기 함수
// ---------------------------------

function drawPlaying() {
  // --- 카메라 이동 로직 ---
  let cameraThreshold = height / 3;
  if (player.onGround && player.pos.y < cameraY - cameraThreshold) {
    cameraY = player.pos.y + cameraThreshold;
  }
  
  push();
  translate(0, -cameraY + height);
  // --- ---

  let scoreRatio = constrain(score / winScore, 0, 1);
  let bgColor = lerpColor(hellColor, heavenColor, scoreRatio);
  background(bgColor);

  generateMap(); 
  cleanupMap(); 
  spawnObstacles(); // 불덩이 생성
  spawnHorizontalHazards(); // *** 새로 추가: 수평 레이저 생성 ***

  // 발판 업데이트 및 그리기
  for (let p of platforms) {
    p.update(); // 움직이거나 부서지는 발판
    p.show();
  }

  // 날개 그리기
  for (let i = wings.length - 1; i >= 0; i--) {
    wings[i].show();
    if (wings[i].hits(player)) {
      score += 10;
      wings.splice(i, 1);
    }
  }
  
  // 불덩이 장애물
  for (let i = obstacles.length - 1; i >= 0; i--) {
    let obs = obstacles[i];
    obs.update();
    obs.show();
    if (obs.hits(player)) { gameState = 'gameOver'; retryButton.show(); }
    if (obs.isOffscreen(cameraY)) { obstacles.splice(i, 1); }
  }

  // *** 새로 추가: 수평 레이저 장애물 ***
  for (let i = horizontalHazards.length - 1; i >= 0; i--) {
    let h = horizontalHazards[i];
    h.update();
    h.show();
    if (h.hits(player)) { gameState = 'gameOver'; retryButton.show(); }
    if (h.isOffscreen()) { horizontalHazards.splice(i, 1); }
  }

  // 플레이어 로직 처리
  handleInput();
  player.applyForce(gravity);
  player.update(); 
  player.checkCollisions(platforms); // 밟으면 부서지는 로직 포함
  player.show();

  // 낙하(게임 오버) 체크
  if (player.pos.y > cameraY + player.h) {
    gameState = 'gameOver';
    retryButton.show();
  }
  
  // 승리 조건 체크
  if (score >= winScore) {
    gameState = 'win';
    retryButton.show();
  }

  pop(); // translate() 효과를 취소
  drawScoreboard();
}

function drawGameOver() {
  background(100, 0, 0); 
  textAlign(CENTER, CENTER);
  fill(255);
  textSize(64);
  text('GAME OVER', width / 2, height / 2 - 40);
  textSize(32);
  text('지옥에서 고통받는 중...', width / 2, height / 2 + 30);
}

function drawWin() {
  background(135, 206, 250); 
  textAlign(CENTER, CENTER);
  fill(255);
  textSize(64);
  text('YOU WIN!', width / 2, height / 2 - 40);
  textSize(32);
  text('천국에 도착했습니다!', width / 2, height / 2 + 30);
  textSize(24);
  text(`최종 점수: ${score}`, width / 2, height / 2 + 80);
}

// ---------------------------------
// 헬퍼 함수
// ---------------------------------

// *** 변경됨: '부서지는 발판' 생성 로직 추가 ***
function generateMap() {
  while (nextPlatformY > cameraY - height - 200) {
    let difficulty = constrain(score / winScore, 0, 0.9); 

    let minW = lerp(150, 100, difficulty);
    let maxW = lerp(280, 200, difficulty);
    let w = random(minW, maxW);
    let x = random(0, width - w);

    let minGap = lerp(80, 100, difficulty);
    let maxGap = lerp(150, 170, difficulty);
    
    let platform;
    
    let movingChance = lerp(0.1, 0.5, difficulty);
    let crumblingChance = lerp(0.1, 0.3, difficulty); // 부서지는 발판 확률 (10% ~ 30%)

    if (random(1) < movingChance) {
      platform = new MovingPlatform(x, nextPlatformY, w, 20);
    } else if (random(1) < crumblingChance) { // 움직이지 않는 발판 중에서
      platform = new CrumblingPlatform(x, nextPlatformY, w, 20);
    } else {
      platform = new Platform(x, nextPlatformY, w, 20);
    }
    
    platforms.push(platform);

    spawnWingOnPlatform(platform);
    
    nextPlatformY -= random(minGap, maxGap);
  }
}

// 지옥 불덩이 생성기 (점수 아이템 근처 회피)
function spawnObstacles() {
  let difficulty = constrain(score / winScore, 0, 1);
  let spawnChance = lerp(0.005, 0.025, difficulty); 
  
  if (random(1) < spawnChance) {
    let safe = false;
    let spawnX, spawnY, spawnSpeed;
    let attempts = 5; 
    let safeDistance = 100; 

    for (let i = 0; i < attempts; i++) {
      spawnX = random(width); 
      spawnY = cameraY - height - 50; 
      spawnSpeed = lerp(3, 7, difficulty); 
      let isNearWing = false;
      for (let w of wings) {
        let onScreen = w.pos.y > (cameraY - height) && w.pos.y < cameraY;
        if (onScreen && (abs(w.pos.x - spawnX) < safeDistance)) { 
          isNearWing = true;
          break;
        }
      }
      if (!isNearWing) { safe = true; break; }
    } 
    if (safe) { obstacles.push(new Obstacle(spawnX, spawnY, spawnSpeed)); }
  }
}

// *** 새로 추가: 수평 레이저 생성기 ***
function spawnHorizontalHazards() {
  let difficulty = constrain(score / winScore, 0, 1);
  // 점수 0점 (0.2%) -> 500점 (1.0%)
  let spawnChance = lerp(0.002, 0.01, difficulty); 

  if (random(1) < spawnChance) {
    // 화면의 랜덤한 높이 (카메라 기준)
    let y = cameraY - random(height * 0.1, height * 0.9);
    
    // 점수 0점 (속도 3) -> 500점 (속도 7)
    let speed = lerp(3, 7, difficulty);
    if (random(1) < 0.5) speed *= -1; // 방향 랜덤

    horizontalHazards.push(new HorizontalHazard(y, speed));
  }
}


// *** 변경됨: 맵 클리너 (수평 레이저 제거 로직 추가) ***
function cleanupMap() {
  // 발판 제거
  for (let i = platforms.length - 1; i >= 0; i--) {
    if (platforms[i].y > cameraY + 100) {
      platforms.splice(i, 1);
    }
  }
  // 날개 제거
  for (let i = wings.length - 1; i >= 0; i--) {
    if (wings[i].pos.y > cameraY + 100) {
      wings.splice(i, 1);
    }
  }
  // 수평 레이저 제거 (y좌표 기준)
  for (let i = horizontalHazards.length - 1; i >= 0; i--) {
    if (horizontalHazards[i].y > cameraY + 100) {
      horizontalHazards.splice(i, 1);
    }
  }
}

// 플랫폼 위에 날개 생성 (가운데 1/3)
function spawnWingOnPlatform(p) {
  // 부서지는 발판이 아닐 때만 가운데 1/3에 안전하게 생성
  if (p instanceof CrumblingPlatform) {
    // 부서지는 발판은 아무데나 (어차피 피해야 하므로)
    let x = random(p.x, p.x + p.w);
    wings.push(new Wing(x, p.y - 20));
  } else {
    // 일반/움직이는 발판은 가운데 1/3
    let x = random(p.x + p.w * 0.33, p.x + p.w * 0.66);
    wings.push(new Wing(x, p.y - 20));
  }
}

// 점수판
function drawScoreboard() {
  fill(255);
  noStroke();
  textSize(24);
  textAlign(LEFT, TOP);
  text(`점수: ${score}`, 20, 20);
  text(`목표: ${winScore}`, 20, 50); 
}

// 키 입력 처리
function handleInput() {
  if (keyIsDown(65)) player.move(-1);
  else if (keyIsDown(68)) player.move(1);
}

function keyPressed() {
  if (key === ' ' || keyCode === 87) player.jump();
}

function keyReleased() {
  if (key === ' ' || keyCode === 87) player.stopJump();
}

// *** 변경됨: 게임 리셋 (수평 레이저 초기화) ***
function resetGame() {
  score = 0;
  
  cameraY = height; 
  nextPlatformY = height - 100; 
  
  platforms = [];
  wings = [];
  obstacles = []; 
  horizontalHazards = []; // *** 수평 레이저 배열 초기화 ***
  
  platforms.push(new Platform(width / 2 - 100, height - 40, 200, 40));

  if (!player) player = new Player(width / 2, height - 100);
  else {
    player.pos = createVector(width / 2, height - 100);
    player.vel = createVector(0, 0);
  }
  
  gameState = 'playing';
  retryButton.hide(); 
}

// ---------------------------------
// 클래스 정의
// ---------------------------------

// 😇 플레이어 클래스
class Player {
  constructor(x, y) {
    this.pos = createVector(x, y);
    this.vel = createVector(0, 0);
    this.acc = createVector(0, 0);
    this.w = 30;
    this.h = 30;
    this.onGround = false; 
    this.drag = 0.92; 
    this.airDrag = 0.98; 
    this.moveForce = 1.2; 
    this.maxSpeed = 7;
    this.groundPlatform = null;
  }

  applyForce(force) {
    this.acc.add(force);
  }

  update() {
    if (this.onGround) this.vel.x *= this.drag; 
    else this.vel.x *= this.airDrag;
    if (abs(this.vel.x) < 0.1) this.vel.x = 0;
    this.vel.add(this.acc);
    this.vel.x = constrain(this.vel.x, -this.maxSpeed, this.maxSpeed);
    this.acc.mult(0); 
    this.pos.add(this.vel);
    if (this.groundPlatform && this.groundPlatform.speed) {
        this.pos.x += this.groundPlatform.speed;
    }
    if (this.pos.x < 0) { this.pos.x = 0; this.vel.x = 0; }
    if (this.pos.x + this.w > width) { this.pos.x = width - this.w; this.vel.x = 0; }
  }
  
  move(dir) {
    this.acc.x += dir * this.moveForce;
  }

  jump() {
    if (this.onGround) {
      this.vel.y = -14; 
      this.onGround = false;
    }
  }

  stopJump() {
    if (this.vel.y < 0) this.vel.y *= 0.5; 
  }

  // *** 변경됨: 밟은 발판이 부서지도록 함 ***
  checkCollisions(platforms) {
    this.onGround = false; 
    this.groundPlatform = null; 

    for (let p of platforms) {
      let horizontalMatch = (this.pos.x + this.w > p.x) && (this.pos.x < p.x + p.w);
      let verticalMatch = (this.pos.y + this.h >= p.y) && 
                          (this.pos.y + this.h - this.vel.y <= p.y); 

      if (horizontalMatch && verticalMatch && this.vel.y >= 0) {
        this.vel.y = 0; 
        this.pos.y = p.y - this.h; 
        this.onGround = true; 
        this.groundPlatform = p; 
        
        // *** 새로 추가: 밟은 발판이 'startCrumble' 함수를 가졌는지? ***
        if (p.startCrumble) {
          p.startCrumble();
        }
      }
    }
  }

  show() {
    fill(255, 255, 0); 
    stroke(0);
    rect(this.pos.x, this.pos.y, this.w, this.h);
  }
}

// 🔩 플랫폼 클래스
class Platform {
  constructor(x, y, w, h) {
    this.x = x;
    this.y = y;
    this.w = w;
    this.h = h;
    this.speed = 0; 
  }
  
  update() { } // 일반 발판은 아무것도 안함

  show() {
    fill(100); 
    noStroke();
    rect(this.x, this.y, this.w, this.h);
  }
}

// 🚚 움직이는 발판 클래스
class MovingPlatform extends Platform {
  constructor(x, y, w, h) {
    super(x, y, w, h); 
    this.startX = x; 
    this.speed = random(1, 2.5); 
    this.range = random(60, 120); 
    if (random(1) < 0.5) this.speed *= -1; 
  }
  
  update() {
    this.x += this.speed;
    if (this.x < this.startX - this.range || this.x > this.startX + this.range) {
      this.speed *= -1;
    }
  }
  
  show() {
    fill(200, 100, 100); // 붉은색
    noStroke();
    rect(this.x, this.y, this.w, this.h);
  }
}

// *** 새로 추가: 부서지는 발판 클래스 ***
class CrumblingPlatform extends Platform {
  constructor(x, y, w, h) {
    super(x, y, w, h);
    this.isCrumbling = false;
    this.crumbleTimer = 45; // 45프레임 (약 0.75초)
    this.shakeX = 0; // 흔들림 효과용
  }
  
  // 플레이어가 밟으면 호출됨
  startCrumble() {
    if (!this.isCrumbling) { // 한번만 시작
      this.isCrumbling = true;
    }
  }
  
  update() {
    if (this.isCrumbling) {
      this.crumbleTimer--;
      
      if (this.crumbleTimer > 0) {
        // 흔들림
        this.shakeX = random(-2, 2);
      } else {
        // 시간 다 되면 낙하
        this.shakeX = 0;
        this.y += 8; // 중력보다 빠르게 떨어짐
      }
    }
  }
  
  show() {
    fill(80, 80, 80, 220); // 어두운 회색
    noStroke();
    rect(this.x + this.shakeX, this.y, this.w, this.h);
  }
}

// ✨ 천사 날개 (아이템) 클래스
class Wing {
  constructor(x, y) {
    this.pos = createVector(x, y);
    this.size = 20; 
  }

  hits(player) {
    let d = dist(this.pos.x, this.pos.y, player.pos.x + player.w / 2, player.pos.y + player.h / 2);
    return d < (this.size / 2 + player.w / 2);
  }

  show() {
    fill(255, 223, 0); 
    noStroke();
    ellipse(this.pos.x, this.pos.y, this.size, this.size);
  }
}

// 🔥 지옥 불덩이 장애물 클래스
class Obstacle {
  constructor(x, y, speed) {
    this.pos = createVector(x, y);
    this.size = 20;
    this.speed = speed;
  }
  
  update() {
    this.pos.y += this.speed; // 아래로 이동
  }
  
  show() {
    fill(255, 0, 0); // 빨간색
    stroke(255, 100, 0); 
    strokeWeight(2);
    ellipse(this.pos.x, this.pos.y, this.size);
    strokeWeight(1); 
  }
  
  hits(player) {
    let p = player;
    let o = this;
    let testX = o.pos.x;
    let testY = o.pos.y;
    if (o.pos.x < p.pos.x) testX = p.pos.x; 
    else if (o.pos.x > p.pos.x + p.w) testX = p.pos.x + p.w; 
    if (o.pos.y < p.pos.y) testY = p.pos.y; 
    else if (o.pos.y > p.pos.y + p.h) testY = p.pos.y + p.h; 
    let d = dist(o.pos.x, o.pos.y, testX, testY);
    return d < o.size / 2;
  }
  
  isOffscreen(camY) {
    return this.pos.y > camY + 100;
  }
}

// *** 새로 추가: 수평 레이저 클래스 ***
class HorizontalHazard {
  constructor(y, speed) {
    this.y = y;
    this.speed = speed;
    this.size = 25;
    
    // 속도에 따라 시작 위치 결정
    if (this.speed > 0) {
      this.x = 0 - this.size; // 왼쪽 밖
    } else {
      this.x = width + this.size; // 오른쪽 밖
    }
  }
  
  update() {
    this.x += this.speed;
  }
  
  show() {
    fill(0, 200, 255); // 밝은 파란색
    stroke(255);
    strokeWeight(2);
    ellipse(this.x, this.y, this.size, this.size * 0.5); // 가로로 얇은 타원
    strokeWeight(1);
  }
  
  // 플레이어와 충돌 검사
  hits(player) {
    let p = player;
    let o = this;
    let testX = o.x;
    let testY = o.y;
    if (o.x < p.pos.x) testX = p.pos.x; 
    else if (o.x > p.pos.x + p.w) testX = p.pos.x + p.w; 
    if (o.y < p.pos.y) testY = p.pos.y; 
    else if (o.y > p.pos.y + p.h) testY = p.pos.y + p.h; 
    let d = dist(o.x, o.y, testX, testY);
    // 타원이므로 반지름을 size/2 (긴축) 기준으로 체크
    return d < this.size / 2;
  }
  
  // 화면 밖으로 완전히 나갔는지
  isOffscreen() {
    if (this.speed > 0 && this.x > width + this.size * 2) {
      return true;
    }
    if (this.speed < 0 && this.x < 0 - this.size * 2) {
      return true;
    }
    return false;
  }
}