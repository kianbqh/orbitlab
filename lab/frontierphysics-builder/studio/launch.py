"""Open a local studio instance or reuse this build on the loopback interface."""
from contextlib import closing
import http.client, json, threading, webbrowser
import server

def installed(port):
    try:
        with closing(http.client.HTTPConnection(server.HOST,port,timeout=1.0)) as conn:
            conn.request("GET","/")
            response=conn.getresponse()
            page=server.PAGE.read_bytes()
            if response.status!=200 or response.read(len(page)+1)!=page:
                return False
            # An older process can serve the new HTML directly from disk.
            conn.request("GET","/api/state")
            response=conn.getresponse()
            if response.status!=200:
                return False
            state=json.loads(response.read(16_000_000))
            return isinstance(state,dict) and state.get("loop_support") is True
    except (OSError,http.client.HTTPException,ValueError,RecursionError):
        return False

def launch():
    if not server.PAGE.is_file():
        raise FileNotFoundError("FrontierPhysics-Studio.html is missing. Rebuild with build.py.")
    port=18765
    instance=None
    while port<18776:
        if installed(port):
            webbrowser.open(f"http://{server.HOST}:{port}/",new=2)
            return
        try:
            instance=server.create_server(port=port)
            break
        except OSError:
            port+=1
    if not instance:
        webbrowser.open(server.PAGE.as_uri(),new=2)
        return
    link=f"http://{server.HOST}:{port}/"
    print("OrbitLab  "+link+"\nKeep this window open for verification. Press Ctrl+C to stop.",flush=True)
    with instance:
        threading.Timer(.4,webbrowser.open,args=(link,2)).start()
        try:
            instance.serve_forever()
        except KeyboardInterrupt:
            pass

if __name__=="__main__":
    launch()
