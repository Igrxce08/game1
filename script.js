const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

// ==========================================
// 1. สถานะเกมและการตั้งค่าระบบลูปเดี่ยว
// ==========================================
let score = 0;
let coinsCollected = 0;
let lives = 3;
let gameOver = false;
let gameSpeed = 7.0; 
let timeLeft = 60;

let lastTime = 0;
let timerAccumulator = 0;
let spawnTimer = 0;
let spawnInterval = 100; 

let obstacles = [];
let coins = [];
let jumpEffects = [];

// ==========================================
// 2. ระบบ Preload รูปภาพ (โหลดครั้งเดียว ป้องกันบั๊กเกมค้าง)
// ==========================================
const playerImg = new Image();
playerImg.src = "mymelody.png";

const kuromiImg = new Image();
kuromiImg.src = "kuromi.png";




// ระบบเสียงเสถียร ป้องกันการขัดจังหวะลูปหลัก
const bgm = new Audio("sound/bgm.mp3");
const jumpSound = new Audio("sound/jump.mp3");
const dieSound = new Audio("sound/die.mp3");
const coinSound = new Audio("sound/coin.mp3");

bgm.loop = true;
bgm.volume = 1;

function startBGM() {
    bgm.play().catch(() => {});
    window.removeEventListener("click", startBGM);
    window.removeEventListener("touchstart", startBGM);
}
window.addEventListener("click", startBGM, { once: true });
window.addEventListener("touchstart", startBGM, { once: true });

// ==========================================
// 3. ระบบฉากหลังชายหาดและทะเลอนิเมชันขยับได้
// ==========================================
let clouds = [
    { x: 120, y: 50, scale: 0.9, speed: 0.3 },
    { x: 550, y: 80, scale: 1.2, speed: 0.5 },
    { x: 950, y: 40, scale: 0.7, speed: 0.2 }
];
let waveOffset = 0;

function drawCloudImage(x, y, scale) {
    ctx.save();
    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    ctx.beginPath();
    ctx.arc(x, y, 35 * scale, 0, Math.PI * 2);
    ctx.arc(x + 45 * scale, y - 12 * scale, 45 * scale, 0, Math.PI * 2);
    ctx.arc(x + 90 * scale, y, 35 * scale, 0, Math.PI * 2);
    ctx.rect(x, y - 12 * scale, 90 * scale, 25 * scale);
    ctx.fill();
    ctx.restore();
}

function drawBackground() {
    // ไล่เฉดสีท้องฟ้าพาสเทลสดใส
    let skyGradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    skyGradient.addColorStop(0, "#b3e5fc");
    skyGradient.addColorStop(0.5, "#e1f5fe");
    skyGradient.addColorStop(0.8, "#fce4ec");
    ctx.fillStyle = skyGradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // วาดก้อนเมฆและล้างขยะพิกัดเมื่อหลุดจออัตโนมัติ
    clouds.forEach(cloud => {
        if (!gameOver) cloud.x -= cloud.speed;
        if (cloud.x + 150 < 0) {
            cloud.x = canvas.width + 50;
            cloud.y = Math.random() * 100 + 20;
        }
        drawCloudImage(cloud.x, cloud.y, cloud.scale);
    });

    // ภูเขาเกาะกลางทะเลลึก
    ctx.fillStyle = "#ffb7d2";
    ctx.beginPath();
    ctx.arc(350, 360, 80, Math.PI, 0);
    ctx.arc(850, 360, 60, Math.PI, 0);
    ctx.fill();

    // ผืนน้ำทะเลขยับพริ้วไหว
    if (!gameOver) waveOffset += 0.04;
    let seaY = 280;
    let seaGradient = ctx.createLinearGradient(0, seaY, 0, 430);
    seaGradient.addColorStop(0, "#4fc3f7");
    seaGradient.addColorStop(0.6, "#0288d1");
    seaGradient.addColorStop(1, "#01579b");
    ctx.fillStyle = seaGradient;
    ctx.fillRect(0, seaY, canvas.width, 430 - seaY);

    // ฟองคลื่นสีขาวม้วนตัวเหนือชายหาด
    ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
    ctx.beginPath();
    for (let x = 0; x <= canvas.width; x += 40) {
        let y = seaY + Math.sin(x * 0.03 + waveOffset) * 5;
        ctx.lineTo(x, y);
    }
    ctx.lineTo(canvas.width, seaY + 20);
    ctx.lineTo(0, seaY + 20);
    ctx.fill();
}

// ==========================================
// 4. ตัวละครหลัก (My Melody) - ล็อกพิกัดชายหาดที่ขยายใหม่
// ==========================================
const GROUND_Y = 360; 
const GRAVITY = 0.9;

const player = {
    x: 120,
    y: GROUND_Y,
    width: 75,
    height: 75,
    velocityY: 0,
    jumping: false,

    update() {
        this.velocityY += GRAVITY;
        this.y += this.velocityY;

        // ล็อกขอบล่างสัมบูรณ์ ป้องกันตัวละครจมทรายค้างเด็ดขาด
        if (this.y >= GROUND_Y) {
            this.y = GROUND_Y;
            this.velocityY = 0;
            this.jumping = false;
        }
        if (this.y < 0) {
            this.y = 0;
            this.velocityY = 0;
        }
    },

    draw() {
        if (playerImg.complete && playerImg.naturalWidth !== 0) {
            ctx.drawImage(playerImg, this.x, this.y, this.width, this.height);
        } else {
            ctx.fillStyle = "#ff69b4";
            ctx.fillRect(this.x, this.y, this.width, this.height);
        }
    },

    jump() {
        if (!this.jumping && !gameOver) {
            this.velocityY = -19.0;
            this.jumping = true;
            if (jumpSound) {
                jumpSound.currentTime = 0;
                jumpSound.play().catch(() => {});
            }
            createJumpEffect(this.x + this.width / 2, this.y + this.height);
        }
    }
};

// ดักปุ่ม Spacebar ไม่ให้หน้าจอเว็บเลื่อนลงล่างขณะเล่นเกม
window.addEventListener("keydown", e => {
    if (e.code === "Space") {
        e.preventDefault();
        player.jump();
    }
});

window.addEventListener("touchstart", e => {
    if (e.target.tagName !== "BUTTON" && !gameOver) {
        player.jump();
    }
});

// ==========================================
// 5. เอฟเฟกต์วงคลื่นน้ำกระจายที่ส้นเท้า
// ==========================================
function createJumpEffect(x, y) {
    jumpEffects.push({ x: x, y: y, radiusX: 6, radiusY: 2, opacity: 1 });
}
function handleJumpEffects() {
    for (let i = jumpEffects.length - 1; i >= 0; i--) {
        let fx = jumpEffects[i];
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(fx.x, fx.y, fx.radiusX, fx.radiusY, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 255, 255, ${fx.opacity})`;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();

        fx.radiusX += 3.5;
        fx.radiusY += 1.2;
        fx.opacity -= 0.06;
        if (fx.opacity <= 0) jumpEffects.splice(i, 1);
    }
}

// ==========================================
// 6. ระบบสปอว์นและประมวลผลวัตถุ (ดึงรูปภาพจากแคชตัวแปรหลักโดยตรง)
// ==========================================
function processObjects() {
    if (gameOver) return;

    spawnTimer++;
    if (spawnTimer >= spawnInterval) {
        spawnTimer = 0;
        spawnInterval = Math.floor(Math.random() * 45) + 75; // กำหนดช่วงห่างการเกิดแบบไดนามิกที่สมดุล

        // ปล่อยสิ่งกีดขวาง
        let isKuromi = Math.random() < 0.7;
        if (isKuromi) {
            obstacles.push({ x: canvas.width + 50, y: GROUND_Y + 20, width: 55, height: 55, img: kuromiImg });
        }

        // ปล่อยเหรียญทองลอยฟ้าเป็นกลุ่มแบบสุ่มแนวระดับ
        if (Math.random() < 0.6) {
            let coinCount = Math.floor(Math.random() * 3) + 1;
            let coinY = Math.random() < 0.5 ? GROUND_Y - 20 : GROUND_Y - 100;
            for (let i = 0; i < coinCount; i++) {
                coins.push({ x: canvas.width + 120 + (i * 45), y: coinY, radius: 14, angle: Math.random() * Math.PI });
            }
        }
    }

    // จัดการสิ่งกีดขวางและดักจับกล่อง Hitbox ชน
    for (let i = obstacles.length - 1; i >= 0; i--) {
        let obs = obstacles[i];
        obs.x -= gameSpeed;

        if (obs.img.complete && obs.img.naturalWidth !== 0) {
            ctx.drawImage(obs.img, obs.x, obs.y, obs.width, obs.height);
        } else {
            ctx.fillStyle = "purple";
            ctx.fillRect(obs.x, obs.y, obs.width, obs.height);
        }

        if (checkCollision(player, obs, 14)) {
            if (dieSound) {
                dieSound.currentTime = 0;
                dieSound.play().catch(() => {});
            }
            obstacles.splice(i, 1);
            lives--;
            updateLivesHUD();
            if (lives <= 0) triggerGameOver();
            continue;
        }

        // เคลียร์ออกจากหน่วยความจำทันทีที่วิ่งทะลุพิกัดจอฝั่งซ้าย เพื่อไม่ให้แรมเต็มจนค้าง
        if (obs.x + obs.width < 0) {
            obstacles.splice(i, 1);
            score += 10;
            updateHUD();
        }
    }

    // จัดการเหรียญทอง 3D พลิกแกน
    for (let i = coins.length - 1; i >= 0; i--) {
        let coin = coins[i];
        coin.x -= gameSpeed;
        coin.angle += 0.08;

        ctx.save();
        ctx.translate(coin.x, coin.y);
        ctx.scale(Math.abs(Math.sin(coin.angle)), 1);
        ctx.beginPath();
        ctx.arc(0, 0, coin.radius, 0, Math.PI * 2);
        ctx.fillStyle = "#ffd700";
        ctx.fill();
        ctx.strokeStyle = "#ff8c00";
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();

        let playerCenterX = player.x + player.width / 2;
        let playerCenterY = player.y + player.height / 2;
        let distance = Math.sqrt((coin.x - playerCenterX)**2 + (coin.y - playerCenterY)**2);

        if (distance < (player.width / 2.2 + coin.radius)) {
            if (coinSound) {
                coinSound.currentTime = 0;
                coinSound.play().catch(() => {});
            }
            coins.splice(i, 1);
            coinsCollected++;
            score += 25;
            updateHUD();
            continue;
        }

        if (coin.x + coin.radius < 0) coins.splice(i, 1);
    }
}

function checkCollision(playerObj, targetObj, padding = 0) {
    return (
        playerObj.x + padding < targetObj.x + targetObj.width &&
        playerObj.x + playerObj.width - padding > targetObj.x &&
        playerObj.y + padding < targetObj.y + targetObj.height &&
        playerObj.y + playerObj.height - padding > targetObj.y
    );
}

// ==========================================
// 7. ระบบเวลาสัมบูรณ์ (เสถียร ไม่ขัดจังหวะลูปหน้าจอ)
// ==========================================
function updateClock(deltaTime) {
    if (gameOver) return;
    timerAccumulator += deltaTime;

    if (timerAccumulator >= 1000) {
        timeLeft--;
        timerAccumulator -= 1000;
        document.getElementById("timer").innerText = "⏰ " + timeLeft;

        // ไต่ระดับความเร็วเกมเพิ่มขึ้นทุกๆ 10 วินาทีเพื่อความท้าทาย
        if (timeLeft % 10 === 0 && gameSpeed < 12) {
            gameSpeed += 0.7;
        }
        if (timeLeft <= 0) triggerGameOver();
    }
}

function updateHUD() {
    document.getElementById("score").innerText = "🏆 Score : " + score;
    document.getElementById("coin").innerText = "🪙 Coins : " + coinsCollected;
}

function updateLivesHUD() {
    let heartStr = "";
    for (let i = 0; i < lives; i++) heartStr += "❤️";
    document.getElementById("life").innerText = heartStr || "💀";
}

// ==========================================
// 8. กลไกลูปความเร็วคงที่สัมบูรณ์ (Unified Game Loop Engine)
// ==========================================
function triggerGameOver() {
    gameOver = true;
    bgm.pause();
    const gameOverDisplay = document.getElementById("gameOver");
    const finalScoreDisplay = document.getElementById("finalScore");
    let resultText = timeLeft <= 0 ? "🎉 เก่งมาก! วิ่งลุยชายหาดสำเร็จจนจบเกมหมดเวลา\n" : "💥 พลาดท่าเข้าซะแล้ว! ลองใหม่อีกรอบนะ\n";
    resultText += `คะแนนรวม: ${score} คะแนน\nเหรียญทองที่เก็บได้: ${coinsCollected} เหรียญ`;
    if (gameOverDisplay && finalScoreDisplay) {
        finalScoreDisplay.innerText = resultText;
        gameOverDisplay.style.display = "block";
    }
}

function restartGame() {
    location.reload();
}
window.restartGame = restartGame;

function gameLoop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    let deltaTime = timestamp - lastTime;
    lastTime = timestamp;

    if (deltaTime > 100) deltaTime = 16; // ตัวกรองแก้ปัญหาเฟรมกระตุกดิ่งเฉียบพลัน

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 1. วาดท้องฟ้า เมฆ เกาะ ทะเล
    drawBackground();

    // 2. วาดพื้นหาดทรายสีทองนวลขนาดใหญ่ใต้เท้าตัวละคร
    ctx.fillStyle = "#ffe082";
    ctx.fillRect(0, GROUND_Y + 72, canvas.width, canvas.height - (GROUND_Y + 72));

    // 3. เส้นฟองคลื่นน้ำซัดขอบชายฝั่งขาวนวล
    ctx.fillStyle = "#fff8e1";
    ctx.fillRect(0, GROUND_Y + 72, canvas.width, 6);

    if (!gameOver) {
        updateClock(deltaTime);
        processObjects(); 
        player.update();
        handleJumpEffects();
        player.draw();

        requestAnimationFrame(gameLoop);
    } else {
        ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "white";
        ctx.font = "bold 50px 'Comic Sans MS', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("GAME OVER", canvas.width / 2, canvas.height / 2 - 10);
    }
}

// เปิดตัวเอนจิ้นลูปเกมให้เริ่มทำงาน
requestAnimationFrame(gameLoop);