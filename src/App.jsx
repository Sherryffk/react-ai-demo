import { useState, useRef } from 'react';

function App() {
  // React 基础：useState 负责存储和更新网页上能看到的数据
  const [inputText, setInputText] = useState('');
  const [chatMessage, setChatMessage] = useState('');
  const [isThinking, setIsThinking] = useState(false);

  // React 进阶：useRef 负责在不刷新页面的情况下，把“中止控制器”死死锁在内存里
  const abortControllerRef = useRef(null);

  async function sendMessage() {
    if (!inputText.trim()) return;//删掉字符串两端的空格

    setChatMessage(''); // 开启新对话前，清空旧内容
    setIsThinking(true);
    
    // 初始化 Mac 网页请求的“紧急刹车闸”
    abortControllerRef.current = new AbortController();

    try {
      const response = await fetch('https://open.bigmodel.cn/api/paas/v4/chat/completions', {
        method: 'POST',
        headers: {
          // ⚠️ 重点：把下面换成你手里的智谱 API Key
          'Authorization': '58a9d0a418b3448cba9e5527b3fe7d19.Isc9n2lFcg4QCIcK ',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'glm-4',
          stream: true, // 🔥 开启流式传输（打字机模式的核心）
          messages: [{ role: 'user', content: inputText }]
        }),
        signal: abortControllerRef.current.signal // 把刹车信号绑定给 fetch
      });

      // 拆解从服务器源源不断推过来的流数据（ReadableStream）
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');

      setIsThinking(false);

      // 开启死循环，直到后端数据全部吐完
      let buffer = ''; // 新增一个缓冲区，用来拼接不完整的字符串

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        buffer += chunk; // 把新收到的文本加到缓冲区里

        // SSE 协议是以两个换行符 \n\n 分隔每一条 data 数据的
        const lines = buffer.split('\n');
        
        // 留下一条可能还没传完整的行，放回缓冲区留到下次循环处理
        buffer = lines.pop() || ''; 

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          
          // 如果后端说 [DONE]，说明真的结束了
          if (trimmed === 'data: [DONE]') break;

          // 如果是以 data: 开头，说明是有效数据
          if (trimmed.startsWith('data:')) {
            try {
              // 1. 裁剪掉开头的 "data: " 6个字符，拿到纯粹的 JSON 字符串
              const jsonStr = trimmed.slice(5).trim();
              
              // 2. 将字符串解析成 JS 对象
              const parsed = JSON.parse(jsonStr);
              
              // 3. 按照层级一路点进去，拿到真正的文本片段 (content)
              const content = parsed.choices?.[0]?.delta?.content || '';
              
              if (content) {
                // 4. 只把洗干净的纯文本拼接到页面上
                setChatMessage((prev) => prev + content);
              }
            } catch (e) {
              // 容错处理：有时候首尾数据格式可能不合规范，跳过即可
              console.log('解析小碎片失败，跳过:', trimmed);
            }
          }
        }
      }

    } catch (error) {
      if (error.name === 'AbortError') {
        setChatMessage((prev) => prev + '\n\n【用户主动中断了生成】');
      } else {
        console.error('报错啦：', error);
      }
    } finally {
      setIsThinking(false);
    }
  }

  function stopGeneration() {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort(); // 触发紧急刹车
    }
  }

  return (
    <div style={{ padding: '20px', maxWidth: '600px', margin: '0 auto', fontFamily: 'sans-serif' }}>
      <h2>我的第一个 React + Agent Demo</h2>
      
      {/* 输入区 */}
      <div style={{ marginBottom: '20px' }}>
        <input 
          value={inputText}
          onChange={(e) => setInputText(e.target.value)} // 手动监听输入
          placeholder="用 React 问点什么吧..." 
          style={{ width: '70%', padding: '8px', marginRight: '10px', borderRadius: '4px', border: '1px solid #ccc' }}
          disabled={isThinking}
        />
        <button onClick={sendMessage} disabled={isThinking} style={{ padding: '8px 15px', cursor: 'pointer' }}>
          {isThinking ? '思考中...' : '发送'}
        </button>
        
        {/* 短路运算符实现：只有在思考中，才显示“停止”按钮 */}
        {isThinking && (
          <button onClick={stopGeneration} style={{ padding: '8px 15px', marginLeft: '10px', color: 'red', cursor: 'pointer' }}>
            停止
          </button>
        )}
      </div>

      {/* 结果区 */}
      <div style={{ border: '1px solid #ccc', padding: '15px', minHeight: '200px', background: '#f9f9f9', whiteSpace: 'pre-wrap', borderRadius: '4px' }}>
        {chatMessage ? chatMessage : <span style={{ color: '#999' }}>AI 的回复会逐字在这里显示...</span>}
      </div>
    </div>
  );
}

export default App;