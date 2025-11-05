import { Client, GatewayIntentBits } from 'discord.js';
import axios from 'axios';
import FormData from 'form-data';
import fetch from 'node-fetch';
import fs from 'fs';import dotenv from 'dotenv';
import { WebSocket } from 'ws';
import { connect } from 'http2';
dotenv.config();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

client.once('clientReady', () => {
  console.log(`Logged in as ${client.user.tag}!`);
});

client.on('messageCreate', async (message) => {
  if (message.author.bot) return;

  const attachment = message.attachments.first();
  if (attachment && attachment.contentType?.startsWith('audio/')) {
    console.log(`Voice message detected: ${attachment.url}`);

    try {
      // Load file into memory
      const buffer = await loadAudio(attachment);

      // Construct filename and URL
      const {filename, filenameNoExt} = generateFilename(message.author.id);
      const url = `https://h820u2bos4.execute-api.us-east-1.amazonaws.com/dev/${filename}`;

      // create form-data body
      const formData = new FormData();
      formData.append('file', buffer, {
        filename: filename,
        contentType: attachment.contentType || 'audio/ogg', 
      });

      // Send to API Gateway endpoint via PUT
      const uploadResponse = await fetch(url, {
        method: 'PUT',
        body: formData,
        headers: formData.getHeaders(),
      });

      if (uploadResponse.ok) {
        const transcriptionUrl = await connectWebSocket(filenameNoExt);
        const response = await fetch(transcriptionUrl);
        const result = await response.text();
        message.reply(result);
      } else {
        message.reply('Upload failed');
      }
    } catch (err) {
      console.error('Upload failed:', err);
      message.reply('Failed to upload your voice message.');
    }
  }
});

const generateFilename = (userId) => {
  const timestamp = Date.now();
  return {filename: `voice_${userId}_${timestamp}.ogg`, filenameNoExt: `voice_${userId}_${timestamp}`};
} 

const loadAudio = async (attachment) => {
      const response = await fetch(attachment.url);
      const buffer = await Buffer.from(await response.arrayBuffer()); //response.buffer() is deprecated -- create array buffer, then Node.js stream
      return buffer; 
}


client.login(process.env.DISCORD_TOKEN);

const connectWebSocket = (fileId) => {
  return new Promise((resolve, reject) => { //Promise to handle websocket API response
    const ws = new WebSocket(`wss://40nrw5iine.execute-api.us-east-1.amazonaws.com/dev/?fileId=${fileId}`);
    
    ws.onopen = () => {
      console.log('WebSocket connection established');
    };

    ws.onmessage = (event) => {
      console.log('Message: ', event.data);
      try {
        const data = JSON.parse(event.data);
        
        if (data.url) {
          ws.close();
          resolve(data.url); //Resolve promise with transcription URL
        } else if (data.error) {
          ws.close();
          reject(new Error(data.error)); //Reject promise with error
        }
      } catch (e) {
        console.error('Error parsing message:', e);
        reject(e);
      }
    };

    ws.onclose = () => {
      console.log('WebSocket connection closed');
    };

    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
      reject(error);
    };
  });
};

//Send request
//Open websocket connection

